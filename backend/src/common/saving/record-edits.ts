import { createHash } from 'node:crypto';
import { ConflictException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { IsObject, IsOptional } from 'class-validator';
import type { AuthUser } from '../auth/auth-user.js';
import { BUSINESS_TIME_ZONE } from '../dates.js';
import { later, say } from '../i18n/language.js';
import { hiddenFieldsFor, serializeForResponse } from '../serialization/response-serializer.js';
import { stack } from '../validation/stack.js';

/**
 * Editing a record someone else may be editing too (docs/SAVING.md, rule 2):
 * the page sends the fields it changed, and in `base` what they held when it
 * read them.
 */

/** What the fields sent held on the page before they were changed, as the API gave them. Left out: applied as it is. */
export type Base = Record<string, unknown>;
export const OptionalBase = () => stack(IsOptional(), IsObject({ message: later('بيانات غير صالحة', 'Données non valides') }));

/** A field changed since the page read it. `by` is null when it was not an edit (a payment moved the amounts due, a flight the dates of its programme). */
export interface FieldChange {
  field: string;
  by: string | null;
  /** The person who is saving changed it themselves, in another window. */
  own: boolean;
  at: Date | null;
}

type Row = Record<string, unknown>;

/** Arrays and objects without what is empty, their keys in order: two values that mean the same give the same text. */
function plain(value: unknown, ignored?: string): unknown {
  if (Array.isArray(value)) return value.map((item) => plain(item, ignored));
  if (value === null || typeof value !== 'object') return value ?? null;
  return Object.entries(value)
    .filter(([key, content]) => content !== null && content !== undefined && key !== ignored)
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([key, content]) => [key, plain(content, ignored)]);
}

/** The value as text, the same for two values that mean the same. A missing value, null and "" all mean "nothing". */
const textOf = (value: unknown, ignored?: string) => JSON.stringify(plain(value === '' ? null : JSON.parse(JSON.stringify(value ?? null)), ignored));
const same = (a: unknown, b: unknown, ignored?: string) => textOf(a, ignored) === textOf(b, ignored);
/** Recognizes a value without keeping it a second time. */
export const markOf = (value: unknown) => createHash('sha256').update(textOf(value)).digest('base64url');

/** The fields sent, without the ones left out by the page. */
const sentFields = (sent: object) => Object.entries(sent).filter(([field, value]) => field !== 'base' && value !== undefined);

/**
 * Refuses (409 `changed_meanwhile`) an edit whose fields were changed since
 * the page read them. Call it in the transaction, once the record is locked.
 * `current`: the record as the API returns it (computed fields included, not
 * the bare columns); the page starts again from it.
 */
export async function assertUnchanged(
  tx: Pick<Prisma.TransactionClient, 'recordEdit'>,
  user: Pick<AuthUser, 'userId' | 'rights'>,
  recordId: string,
  sent: { base?: Base },
  current: object,
): Promise<void> {
  const { base } = sent;
  if (!base) return;
  const now = serializeForResponse(current, undefined, hiddenFieldsFor(user)) as Row;
  // `field in now`: nobody learns what a hidden cost is by guessing it here.
  const moved = sentFields(serializeForResponse({ ...sent }) as Row)
    // Already what is wanted: the same edit sent again, or a colleague who typed the same.
    // Without the ids: a hotel just added got its own from the first try.
    .filter(([field, wanted]) => field in now && field in base && !same(now[field], base[field]) && !same(now[field], wanted, 'id'))
    .map(([field]) => field);
  if (moved.length === 0) return;

  const edits = await tx.recordEdit.findMany({
    where: { recordId, field: { in: moved } },
    select: { field: true, userId: true, changedAt: true, mark: true, user: { select: { name: true } } },
  });
  const changes = moved.map((field): FieldChange => {
    // Another value than the one that edit left: whoever made it is not the one to name.
    const edit = edits.find((line) => line.field === field && line.mark === markOf(now[field]));
    return { field, by: edit?.user.name ?? null, own: edit?.userId === user.userId, at: edit?.changedAt ?? null };
  });
  throw new ConflictException({ statusCode: 409, error: 'Conflict', code: 'changed_meanwhile', message: inWords(changes), changes, current: now });
}

/** Remembers who changed which fields, for the next person whose page is older. */
export async function noteEdit(
  tx: Pick<Prisma.TransactionClient, 'recordEdit'>,
  user: Pick<AuthUser, 'userId'>,
  recordId: string,
  sent: object,
  before: object,
  after: object,
): Promise<void> {
  const [was, now] = [before, after].map((row) => serializeForResponse(row) as Row);
  const fields = sentFields(sent).map(([field]) => field).filter((field) => !same(was[field], now[field]));
  for (const field of fields) {
    const line = { userId: user.userId, changedAt: new Date(), mark: markOf(now[field]) };
    await tx.recordEdit.upsert({ where: { recordId_field: { recordId, field } }, create: { recordId, field, ...line }, update: line });
  }
}

/**
 * A list edited by two people: what this one added, changed or removed is
 * applied to the list as it is now. `keyOf` names an item.
 */
export function mergeList<T>(stored: readonly T[], base: readonly T[], sent: readonly T[], keyOf: (item: T) => string): T[] {
  const byKey = (items: readonly T[]) => new Map(items.map((item) => [keyOf(item), item]));
  const [now, was, wanted] = [byKey(stored), byKey(base), byKey(sent)];
  const kept = sent.flatMap((item) => {
    const old = was.get(keyOf(item));
    if (old === undefined || !same(old, item)) return [item];
    // Untouched here: as the colleague left it, or gone with them.
    return now.get(keyOf(item)) ?? [];
  });
  return [...kept, ...stored.filter((item) => !was.has(keyOf(item)) && !wanted.has(keyOf(item)))];
}

/** One sentence, for the places that only show the message. */
function inWords(changes: readonly FieldChange[]): string {
  const latest = changes.filter(({ at }) => at !== null).sort((a, b) => b.at!.getTime() - a.at!.getTime())[0];
  const advice = say('راجعها ثم أعد المحاولة', 'Vérifiez-les, puis recommencez');
  if (!latest) return `${say('تغيّرت هذه البيانات بعد أن فتحتها.', 'Ces informations ont changé depuis que vous les avez ouvertes.')} ${advice}`;
  const time = new Intl.DateTimeFormat('fr-FR', { timeZone: BUSINESS_TIME_ZONE, hour: '2-digit', minute: '2-digit' }).format(latest.at!);
  const who = latest.own ? null : latest.by;
  return who
    ? `${say(`غيّر ${who} هذه البيانات على الساعة ${time}، بعد أن فتحتها.`, `${who} a modifié ces informations à ${time}, après que vous les avez ouvertes.`)} ${advice}`
    : `${say(`غيّرت هذه البيانات على الساعة ${time} من نافذة أخرى.`, `Vous avez modifié ces informations à ${time} dans une autre fenêtre.`)} ${advice}`;
}

import { useState } from "react";
import { useTranslations } from "use-intl";
import { askForEach } from "@/components/customers/import/use-matches";
import { useDraftLines } from "@/components/customers/import/use-draft-lines";
import { PHOTO_REQUIRED, usePassportBatch, type PhotoLine } from "@/components/customers/import/use-passport-batch";
import { ApiError, api } from "@/lib/api/client";
import { familyToJoin } from "@/lib/api/family";
import { queryKeys, useApiAction } from "@/lib/api/queries";
import type { Customer } from "@/lib/api/types";
import { comingWith, familyBlocked, payerAmong, relationOf, seenTwice } from "@/lib/import/family";
import { toImportRow } from "@/lib/import/lines";
import type { ReviewedLine } from "@/lib/import/review";

/** Whose family it is. */
export type FamilyPayer = Pick<Customer, "id" | "name" | "familyId">;
/** `payer`: one of the people, when the booking had none yet. */
export type Family = { people: Customer[]; payer: Customer | null };

type Person = ReviewedLine<PhotoLine>;

/** Too many requests, a session that ended...: says nothing about the person. */
const NOT_ABOUT_THEM = [401, 403, 408, 429];
const isRefusal = (error: unknown): error is ApiError =>
  error instanceof ApiError && !error.unsure && error.status >= 400 && error.status < 500 && !NOT_ABOUT_THEM.includes(error.status);

/**
 * A family typed from its passport photos, for a booking (UI audit, piece 6,
 * step D). The photos are read and compared as on the import page; the files
 * are then created one by one, as the quick customer form does, so this needs
 * no more rights than booking.
 */
export function useFamilyPhotos(bookingPayer: FamilyPayer | null) {
  const t = useTranslations("customers");
  const run = useApiAction();
  const batch = usePassportBatch(useDraftLines<PhotoLine>(PHOTO_REQUIRED, askForEach));
  const [payerId, setPayerId] = useState<number | null>(null);
  /** The payer once their file is there and others join their family: it can no longer be someone else. */
  const [headId, setHeadId] = useState<number | null>(null);
  const [relations, setRelations] = useState<ReadonlyMap<number, string>>(new Map());
  /** Photos of the same name and birth date that staff said are two people. */
  const [apart, setApart] = useState<ReadonlySet<number>>(new Set());
  const [saving, setSaving] = useState(false);

  const people = comingWith(batch.reviewed);
  const payer = bookingPayer ? null : payerAmong(people, headId ?? payerId);
  const relation = ({ line }: Person) => relationOf(relations.get(line.id), line.values.gender);

  /** The file of someone who is already a customer. */
  const open = (id: string) => run(() => api.get<Customer>(`/customers/${id}`), { fallback: t("quick.failed") });

  /** The person's file, created in the family of `head`. Null: refused, or no certain answer; what to do is said on screen. */
  const fileOf = async ({ line, match, status }: Person, head: FamilyPayer | null): Promise<Customer | null> => {
    const known = line.saved ?? match?.holder ?? line.same;
    if (status !== "ready" && known) {
      const found = await open(known.id);
      return found.ok ? found.data : null;
    }
    let refusal: string | undefined;
    const result = await run(
      async (save) => {
        refusal = undefined;
        try {
          const names = { familyId: { label: t("form.tabs.family"), text: null } };
          const family = head ? { familyId: await familyToJoin(save, head, names), familyRelation: relation({ line, status }) } : {};
          const person = toImportRow(line.values, line.fileId ? { passportFileId: line.fileId } : {});
          return await save.post<Customer>("/customers", { ...person, ...family });
        } catch (error) {
          if (isRefusal(error)) refusal = error.message;
          throw error;
        }
      },
      { invalidate: [queryKeys.customers], fallback: t("quick.failed") },
    );
    if (result.ok) {
      const { id, name } = result.data;
      batch.change(line.id, (old) => ({ ...old, saved: { id, name } }));
      return result.data;
    }
    if (refusal) {
      batch.change(line.id, (old) => ({ ...old, refusal }));
      batch.show(line.id);
    }
    // Perhaps recorded without an answer, or by a colleague meanwhile: the passport number tells.
    batch.askAgain();
    return null;
  };

  /**
   * The files of everyone, the payer's first: the others join their family.
   * Null when one could not be saved; the files made so far are kept, and
   * pressing again goes on from there.
   */
  const save = async (): Promise<Family | null> => {
    setSaving(true);
    try {
      const files = new Map<number, Customer>();
      let head = bookingPayer;
      if (payer) {
        const file = await fileOf(payer, null);
        if (!file) return null;
        files.set(payer.line.id, file);
        head = file;
        setHeadId(payer.line.id);
      }
      for (const person of people) {
        if (person === payer) continue;
        const file = await fileOf(person, head);
        if (!file) return null;
        files.set(person.line.id, file);
        // The first one to join starts the payer's family. Someone already a customer keeps their own.
        if (head && !head.familyId && person.status === "ready" && file.familyId) head = { ...head, familyId: file.familyId };
      }
      const all = people.map(({ line }) => files.get(line.id)).filter((file) => file !== undefined);
      return { people: all, payer: (payer && files.get(payer.line.id)) ?? null };
    } finally {
      setSaving(false);
    }
  };

  return {
    batch,
    people,
    /** The one who pays, among these people. */
    payer,
    payerFixed: headId !== null,
    choosePayer: setPayerId,
    relation,
    setRelation: (id: number, relation: string) => {
      setRelations((all) => new Map(all).set(id, relation));
      setPayerId((chosen) => (chosen === id ? null : chosen));
    },
    /** Someone photographed with two passports, it seems: staff decide. */
    twice: seenTwice(people, apart),
    setApart: (id: number) => setApart((all) => new Set(all).add(id)),
    blocked: familyBlocked(people, bookingPayer !== null || payer !== null),
    saving,
    save,
  };
}

export type FamilyPhotos = ReturnType<typeof useFamilyPhotos>;

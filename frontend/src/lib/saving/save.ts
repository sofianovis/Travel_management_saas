import { isEmpty, keepMine, keepTheirs, type Edit } from "./edit.ts";
import { newId } from "../uuid.ts";

/**
 * One save, from the press of the button to an answer that is certain
 * (docs/SAVING.md). When no answer comes, the person may send the same thing
 * again: it goes with the same key, and the API records it once.
 */

/** A field changed by someone else since the window read it. */
export interface FieldChange {
  field: string;
  by: string | null;
  own: boolean;
  at: string | null;
}

/** The API's 409 `changed_meanwhile`. `message`: one sentence, in the page's language. */
export interface ChangedMeanwhile {
  code: "changed_meanwhile";
  message: string;
  changes: FieldChange[];
  current: Record<string, unknown>;
}

/** Names of the fields in the question about a colleague's change. `text` writes a value; null: the value says nothing to people. */
export type FieldNames = Record<string, string | { label: string; text: ((value: unknown) => string | null) | null }>;

export interface Conflict {
  changed: ChangedMeanwhile;
  /** What this person typed. */
  mine: Record<string, unknown>;
  names: FieldNames;
}

/** Asks the person, in a window over the others (components/shell/SaveQuestions). */
export interface Asker {
  unsure(): Promise<"again" | "leave">;
  changed(conflict: Conflict): Promise<"mine" | "theirs" | "back">;
  /** An answer came: the question goes away. */
  settled(): void;
}

interface SendOptions {
  key?: string;
  timeout?: number;
}
export interface Transport {
  post<T>(path: string, body: unknown, options: SendOptions): Promise<T>;
  patch<T>(path: string, body: unknown, options: SendOptions): Promise<T>;
}

/** Longer than any save takes on the server, retry included; without it a lost connection leaves the button turning for minutes. */
const TIMEOUT = 45_000;

/** The person went back to the window to look at what they typed. */
class WentBack extends Error {}

const codeOf = (error: unknown) => (error as { body?: { code?: unknown } } | null)?.body?.code;
/** No answer, or one that does not say whether it was recorded. */
const isUnsure = (error: unknown) => (error as { unsure?: boolean } | null)?.unsure === true || codeOf(error) === "still_saving";
/** Refused at the door (sign-in, rights, too many requests), before the API looked at the key: says nothing about an earlier try. */
const AT_THE_DOOR = [401, 403, 429];
const isAtTheDoor = (error: unknown) => AT_THE_DOOR.includes((error as { status?: number } | null)?.status ?? 0);

/** The requests of one save. Sent through it, they can be sent again without being recorded twice. */
export class Save {
  private readonly keys = new Map<string, string>();
  /** The edits already settled: `action` runs again from its start, and nobody is asked twice. */
  private readonly settled = new Map<string, unknown>();
  private failure: unknown = null;
  private wrote = false;
  private leftOut = false;
  /** A try of this save went without an answer. */
  private unsure = false;

  private readonly transport: Transport;
  private readonly ask: Asker;

  constructor(transport: Transport, ask: Asker) {
    this.transport = transport;
    this.ask = ask;
  }

  /** Nothing was left to write: no message then says "saved". */
  get nothing(): boolean {
    return this.leftOut && !this.wrote;
  }

  /** Records something new, or acts on a record: once, however often it is sent. */
  post<T>(path: string, body: unknown = {}): Promise<T> {
    return this.send((options) => this.transport.post<T>(path, body, options), this.keyFor("POST", path, body));
  }

  /** A change that would not mean the same the second time (closing a till). Edits use `edit`. */
  patch<T>(path: string, body: unknown): Promise<T> {
    return this.send((options) => this.transport.patch<T>(path, body, options), this.keyFor("PATCH", path, body));
  }

  /**
   * Changes a record, never over a colleague's change without asking. Needs no
   * key: a field that already holds what is sent is not a conflict. Null when
   * nothing was left to change: the person kept what the colleague put.
   */
  async edit<T>(path: string, edit: Edit, names: FieldNames = {}): Promise<T | null> {
    const request = `${path} ${JSON.stringify([edit.changes, edit.base])}`;
    if (!this.settled.has(request)) this.settled.set(request, await this.settle(path, edit, names));
    return this.settled.get(request) as T | null;
  }

  private async settle(path: string, edit: Edit, names: FieldNames): Promise<unknown> {
    let left = edit;
    while (!isEmpty(left)) {
      try {
        return await this.send((options) => this.transport.patch(path, { ...left.changes, base: left.base }, options));
      } catch (error) {
        if (codeOf(error) !== "changed_meanwhile") throw error;
        const changed = (error as { body: ChangedMeanwhile }).body;
        const moved = changed.changes.map(({ field }) => field);
        const answer = await this.ask.changed({ changed, mine: left.changes, names });
        if (answer === "back") throw new WentBack();
        left = answer === "mine" ? keepMine(left, moved, changed.current) : keepTheirs(left, moved);
      }
    }
    this.leftOut = true;
    return null;
  }

  /** The request that failed can be sent again as it is. */
  mayRepeat(error: unknown): boolean {
    if (error !== this.failure) return false;
    if (isUnsure(error)) this.unsure = true;
    return isUnsure(error) || (this.unsure && isAtTheDoor(error));
  }

  private keyFor(method: string, path: string, body: unknown): string {
    const request = `${method} ${path} ${JSON.stringify(body)}`;
    const key = this.keys.get(request) ?? newId();
    this.keys.set(request, key);
    return key;
  }

  private async send<T>(request: (options: SendOptions) => Promise<T>, key?: string): Promise<T> {
    try {
      const answer = await request({ key, timeout: TIMEOUT });
      this.wrote = true;
      return answer;
    } catch (error) {
      this.failure = error;
      throw error;
    }
  }
}

export type Outcome<T> =
  | { kind: "saved"; data: T; nothing: boolean }
  /** `recorded`: it is in the list, but its answer is lost. `left`: the person will look in the list. `back`: to the window. */
  | { kind: "recorded" | "failed"; error: unknown }
  | { kind: "left" | "back" };

/** Runs `action` until an answer is certain, or the person gives up. */
export async function runSave<T>(action: (save: Save) => Promise<T>, transport: Transport, ask: Asker): Promise<Outcome<T>> {
  const save = new Save(transport, ask);
  try {
    for (;;) {
      try {
        const data = await action(save);
        return { kind: "saved", data, nothing: save.nothing };
      } catch (error) {
        if (error instanceof WentBack) return { kind: "back" };
        if (codeOf(error) === "already_saved") return { kind: "recorded", error };
        if (!save.mayRepeat(error)) return { kind: "failed", error };
        if ((await ask.unsure()) === "leave") return { kind: "left" };
      }
    }
  } finally {
    ask.settled();
  }
}

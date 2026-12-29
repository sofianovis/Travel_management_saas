import { useEffect, useRef, useState } from "react";
import { useTranslations } from "use-intl";
import { ApiError, api, errorMessage } from "@/lib/api/client";
import type { PassportReading, PhotoReading } from "@/lib/api/types";
import type { StoredFileSummary } from "@/lib/files";
import { trustedValues } from "@/lib/forms/passport";
import { emptyValues, type ImportField } from "@/lib/import/fields";
import { FileError, openPhotos, type FileProblem, type PhotoSource } from "@/lib/import/open-files";
import { nextToDo, type DraftLine } from "@/lib/import/review";
import { uploadPassport } from "../use-customer-files";
import type { DraftLines } from "./use-draft-lines";

/** A line that comes from a passport photo. */
export interface PhotoLine extends DraftLine {
  source: PhotoSource;
  photo: StoredFileSummary | null;
  turn: number;
  reading: PassportReading | null;
  /** Why the photo could not be sent or read. */
  error: string;
}

/** Staff can always copy the number from the photo. */
export const PHOTO_REQUIRED: readonly ImportField[] = ["passport"];

/** Two at a time: one is read while the next is sent, and colleagues' photos still find a place in the queue. */
const AT_ONCE = 2;
/** The reader answers 503 when many photos wait. */
const BUSY_WAITS = [3_000, 6_000, 12_000];

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function readWhenFree(fileId: string, fallback: string): Promise<PhotoReading> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await api.post<PhotoReading>("/passports/read", { fileId }, { fallback });
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 503) || attempt === BUSY_WAITS.length) throw error;
      await pause(BUSY_WAITS[attempt]);
    }
  }
}

/** A photo waiting to be sent and read. */
type Waiting = { id: number; source: PhotoSource };
/** The photos being sent; others, or leaving the page, stop them. */
type Run = { stopped: boolean; queue: Waiting[]; workers: number; last: number };
const newRun = (): Run => ({ stopped: false, queue: [], workers: 0, last: 0 });

const newLine = ({ id, source }: Waiting): PhotoLine => ({
  id,
  values: emptyValues(),
  problems: {},
  pending: "reading",
  source,
  photo: null,
  turn: 0,
  reading: null,
  error: "",
});

/**
 * Many passport photos: each is sent, read, shown beside its values, and
 * compared by staff before it can be saved. `lines`: where they are kept, and
 * how they are saved.
 */
export function usePassportBatch<D extends DraftLines<PhotoLine>>(lines: D) {
  const t = useTranslations("imports.passports");
  const common = useTranslations("common");
  const reader = useTranslations("customers.reader");
  const labels = useTranslations("labels");
  const { setLines, change, reviewed } = lines;
  const [opening, setOpening] = useState(false);
  const [problem, setProblem] = useState<FileProblem | null>(null);
  const [ignored, setIgnored] = useState<string[]>([]);
  /** The photo being compared. Chosen once and kept: it never changes under someone's eyes. */
  const [current, setCurrent] = useState<number | null>(null);
  const batch = useRef(newRun());

  useEffect(() => {
    const running = batch;
    return () => {
      running.current.stopped = true;
    };
  }, []);

  /** An entry of the ZIP that cannot be unpacked is said in our words, not in the library's. */
  const send = async (source: PhotoSource) => {
    const file = await source.open().catch(() => {
      throw new Error(common("files.notImage"));
    });
    return uploadPassport(file);
  };

  /** Sends (once) and reads one photo. */
  const process = async (id: number, source: PhotoSource, sent: StoredFileSummary | null, run: Run) => {
    let photo = sent;
    try {
      photo ??= await send(source);
    } catch (error) {
      const reason = error instanceof Error && error.message ? error.message : t("sendFailed");
      if (!run.stopped) change(id, (line) => ({ ...line, pending: "failed", error: reason }));
      return;
    }
    if (run.stopped) return;
    let answer: PhotoReading = { reading: null, turn: 0 };
    let failure = "";
    try {
      answer = await readWhenFree(photo.id, reader("failed"));
    } catch (error) {
      failure = errorMessage(error, reader("failed"));
    }
    const read = answer.reading ? trustedValues(answer.reading, labels("nationality.algerian")) : {};
    if (run.stopped) return;
    const { id: fileId } = photo;
    change(id, (line) => ({
      ...line,
      pending: undefined,
      fileId,
      photo,
      turn: answer.turn,
      reading: answer.reading,
      error: failure,
      // What staff typed before asking to read the photo again stays where the reading finds nothing.
      values: { ...line.values, ...read },
      problems: {},
      compared: false,
    }));
    setCurrent((shown) => shown ?? id);
  };

  /** Takes the photos one after another until none waits. */
  const work = async (run: Run) => {
    run.workers++;
    for (let next = run.queue.shift(); next && !run.stopped; next = run.queue.shift()) await process(next.id, next.source, null, run);
    run.workers--;
  };

  /** Opens the files chosen. `more`: added to the photos already here, instead of taking their place. */
  const open = async (files: File[], more: boolean) => {
    setOpening(true);
    setProblem(null);
    try {
      const { photos, ignored } = await openPhotos(files);
      if (!more) {
        batch.current.stopped = true;
        batch.current = newRun();
        setCurrent(null);
      }
      const run = batch.current;
      const added = photos.map((source) => ({ id: ++run.last, source }));
      setIgnored((before) => (more ? [...before, ...ignored] : ignored));
      setLines((before) => [...(more ? before : []), ...added.map(newLine)]);
      run.queue.push(...added);
      while (run.workers < AT_ONCE && run.queue.length > 0) void work(run);
    } catch (error) {
      setProblem(error instanceof FileError ? error.problem : "notZip");
    } finally {
      setOpening(false);
    }
  };

  /** Sends or reads again a photo that failed. */
  const again = (line: PhotoLine) => {
    change(line.id, (old) => ({ ...old, pending: "reading", error: "" }));
    void process(line.id, line.source, line.photo, batch.current);
  };

  const goOn = () => setCurrent((shown) => nextToDo(reviewed, shown ?? 0));

  return {
    ...lines,
    opening,
    problem,
    ignored,
    current: reviewed.find(({ line }) => line.id === current) ?? null,
    show: setCurrent,
    goOn,
    confirm: (id: number) => {
      change(id, (line) => ({ ...line, compared: true }));
      goOn();
    },
    start: (files: File[]) => open(files, false),
    /** One more photo, or several: on a phone they are often taken one by one. */
    add: (files: File[]) => open(files, true),
    again,
    reset: () => {
      batch.current.stopped = true;
      setLines([]);
      setCurrent(null);
      setIgnored([]);
      setProblem(null);
    },
  };
}

export type PassportBatch<D extends DraftLines<PhotoLine> = DraftLines<PhotoLine>> = ReturnType<typeof usePassportBatch<D>>;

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
import { useImportLines } from "./use-import-lines";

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
const REQUIRED: readonly ImportField[] = ["passport"];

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

/** Many passport photos: each is sent, read, shown beside its values, and compared by staff before it can be saved. */
export function usePassportBatch() {
  const t = useTranslations("imports.passports");
  const common = useTranslations("common");
  const reader = useTranslations("customers.reader");
  const labels = useTranslations("labels");
  const lines = useImportLines<PhotoLine>("passports", REQUIRED);
  const { setLines, change, reviewed } = lines;
  const [opening, setOpening] = useState(false);
  const [problem, setProblem] = useState<FileProblem | null>(null);
  const [ignored, setIgnored] = useState<string[]>([]);
  /** The photo being compared. Chosen once and kept: it never changes under someone's eyes. */
  const [current, setCurrent] = useState<number | null>(null);
  /** The batch being sent; another one, or leaving the page, stops it. */
  const batch = useRef({ stopped: false });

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
  const process = async (id: number, source: PhotoSource, sent: StoredFileSummary | null, run: { stopped: boolean }) => {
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

  const start = async (files: File[]) => {
    setOpening(true);
    setProblem(null);
    try {
      const { photos, ignored } = await openPhotos(files);
      batch.current.stopped = true;
      const run = { stopped: false };
      batch.current = run;
      setIgnored(ignored);
      setCurrent(null);
      setLines(
        photos.map((source, i) => ({
          id: i + 1,
          values: emptyValues(),
          problems: {},
          pending: "reading",
          source,
          photo: null,
          turn: 0,
          reading: null,
          error: "",
        })),
      );
      let next = 0;
      const worker = async () => {
        while (next < photos.length && !run.stopped) {
          const index = next++;
          await process(index + 1, photos[index], null, run);
        }
      };
      void Promise.all(Array.from({ length: AT_ONCE }, worker));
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
    start,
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

export type PassportBatch = ReturnType<typeof usePassportBatch>;

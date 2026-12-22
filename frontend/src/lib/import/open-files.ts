import type { Table } from "./columns.ts";

/**
 * Opens the files staff choose, in the browser: nothing is sent before they
 * have seen it. The two libraries are loaded only when a file needs them.
 */

/** Why a file cannot be used; a key of the "customers.import.fileErrors" texts. */
export type FileProblem = "oldExcel" | "notList" | "emptyList" | "tooLong" | "tooBig" | "notZip" | "noPhoto" | "tooManyPhotos";
export class FileError extends Error {
  readonly problem: FileProblem;
  constructor(problem: FileProblem) {
    super(problem);
    this.problem = problem;
  }
}

export interface Sheet {
  name: string;
  table: Table;
}

export const MAX_LINES = 1000;
const MAX_LIST_BYTES = 10 * 1024 * 1024;

const startsWith = (bytes: Uint8Array, ...expected: number[]) => expected.every((byte, i) => bytes[i] === byte);
const isZip = (bytes: Uint8Array) => startsWith(bytes, 0x50, 0x4b, 0x03, 0x04);
/** .xls files, and .xlsx files protected by a password. */
const isOldOffice = (bytes: Uint8Array) => startsWith(bytes, 0xd0, 0xcf, 0x11, 0xe0);

/** The sheets of an Excel file (.xlsx) or a CSV file that hold something. The content decides, not the file's name. */
export async function openList(file: Blob): Promise<Sheet[]> {
  if (file.size > MAX_LIST_BYTES) throw new FileError("tooBig");
  const bytes = new Uint8Array(await file.arrayBuffer());
  let sheets: Sheet[];
  if (isOldOffice(bytes)) {
    throw new FileError("oldExcel");
  } else if (isZip(bytes)) {
    // The variant without a background thread: a list of customers is read at once.
    const { default: readExcel } = await import("read-excel-file/universal-single-thread");
    const read = await readExcel(new Blob([bytes])).catch(() => {
      throw new FileError("notList");
    });
    sheets = read.map(({ sheet, data }) => ({ name: sheet, table: data as Table }));
  } else {
    const { decodeText, parseCsv } = await import("./csv-table.ts");
    const text = decodeText(bytes);
    // A photo or a PDF has bytes that no text has.
    if (text.includes("\0") || text.startsWith("%PDF")) throw new FileError("notList");
    sheets = [{ name: "", table: parseCsv(text) }];
  }
  const filled = sheets.filter(({ table }) =>
    table.some((row) => row.some((cell) => cell !== null && cell !== undefined && String(cell).trim() !== "")),
  );
  if (filled.length === 0) throw new FileError("emptyList");
  return filled;
}

/** A photo of the batch, taken out of the ZIP only when its turn comes. */
export interface PhotoSource {
  name: string;
  open: () => Promise<File>;
}

export const MAX_PHOTOS = 100;
const MAX_ZIP_BYTES = 300 * 1024 * 1024;
/** One photo out of a ZIP: a file that claims more is not a photo. */
const MAX_PHOTO_BYTES = 40 * 1024 * 1024;

const PHOTO_TYPES: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };
const typeOf = (name: string) => PHOTO_TYPES[name.split(".").pop()?.toLowerCase() ?? ""];
const baseName = (path: string) => path.split(/[\\/]/).pop() ?? path;

/** The photos chosen one by one or inside ZIP files, and the names of the files that are neither. */
export async function openPhotos(files: readonly File[]): Promise<{ photos: PhotoSource[]; ignored: string[] }> {
  const photos: PhotoSource[] = [];
  const ignored: string[] = [];
  for (const file of files) {
    if (/\.zip$/i.test(file.name) || /zip/.test(file.type)) {
      const inside = await openZip(file);
      photos.push(...inside.photos);
      ignored.push(...inside.ignored);
    } else if (Object.values(PHOTO_TYPES).includes(file.type) || typeOf(file.name)) {
      photos.push({ name: file.name, open: () => Promise.resolve(file) });
    } else {
      ignored.push(file.name);
    }
  }
  if (photos.length === 0) throw new FileError("noPhoto");
  if (photos.length > MAX_PHOTOS) throw new FileError("tooManyPhotos");
  return { photos, ignored };
}

/**
 * Whether a ZIP is protected by a password: the flags of its last entry, in the
 * list of entries that ends the file. (The library would unpack nonsense.)
 */
function isLocked(bytes: Uint8Array): boolean {
  for (let i = bytes.length - 46; i >= Math.max(0, bytes.length - 1024 * 1024); i--) {
    if (startsWith(bytes.subarray(i, i + 4), 0x50, 0x4b, 0x01, 0x02)) return (bytes[i + 8] & 1) === 1;
  }
  return false;
}

async function openZip(file: File): Promise<{ photos: PhotoSource[]; ignored: string[] }> {
  if (file.size > MAX_ZIP_BYTES) throw new FileError("tooBig");
  const { unzipSync } = await import("fflate");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (isLocked(bytes)) throw new FileError("notZip");
  const photos: PhotoSource[] = [];
  const ignored: string[] = [];
  try {
    // The filter sees every entry; refusing them all lists the ZIP without unpacking it.
    unzipSync(bytes, {
      filter: ({ name: path, originalSize }) => {
        const name = baseName(path);
        // Folders, and the hidden files Macs add.
        if (name === "" || name.startsWith(".") || path.startsWith("__MACOSX/")) return false;
        const type = typeOf(name);
        if (!type || originalSize > MAX_PHOTO_BYTES) {
          ignored.push(name);
          return false;
        }
        photos.push({
          name,
          open: async () => {
            const [content] = Object.values(unzipSync(bytes, { filter: (entry) => entry.name === path }));
            return new File([content], name, { type });
          },
        });
        return false;
      },
    });
  } catch {
    throw new FileError("notZip");
  }
  return { photos, ignored };
}

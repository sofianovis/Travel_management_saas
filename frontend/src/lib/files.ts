import { toast } from "sonner";
import { api, ApiError, apiFetch, errorMessage } from "./api";
import type { FilePurpose, StoredFileSummary } from "./api/types";
import { tr } from "./i18n/browser";
import { API_URL } from "./config";

export type { FilePurpose, StoredFileSummary } from "./api/types";

/**
 * Private files (passport scans, photos, attachments, logo).
 *
 * Files are uploaded first (POST /files) and the returned id is saved with
 * the record (customer, booking, settings). They are read with the user's
 * access token (GET /files/:id) and shown through short-lived `blob:` URLs:
 * a plain <img src="/api/files/..."> cannot send the Authorization header
 * (the token lives in memory, not in a cookie), and files are not public.
 */

/** Same limit as the API (5 MB). */
export const MAX_FILE_BYTES = 5 * 1024 * 1024;

export const isPdf = (file: Pick<StoredFileSummary, "mimeType"> | null | undefined) => file?.mimeType === "application/pdf";

/** Uploads one file; throws an Error with a message to show on refusal. */
export async function uploadFile(file: Blob, purpose: FilePurpose, name: string): Promise<StoredFileSummary> {
  if (file.size > MAX_FILE_BYTES) throw new Error(tr("common.files.tooLarge"));
  const body = new FormData();
  body.append("purpose", purpose);
  body.append("file", file, name);
  return api.post<StoredFileSummary>("/files", body, { fallback: tr("common.files.uploadFailed") });
}

/** The content of a private file. */
async function fetchFile(id: string): Promise<Blob> {
  // A binary reply, so the low-level fetch rather than the JSON client.
  const res = await apiFetch(`${API_URL}/files/${encodeURIComponent(id)}`);
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new ApiError(res.status, typeof body?.message === "string" ? body.message : tr("common.files.openFailed"), body);
  }
  return res.blob();
}

/** A `blob:` URL for a private file. The caller must URL.revokeObjectURL it when done. */
export async function fetchFileUrl(id: string): Promise<string> {
  return URL.createObjectURL(await fetchFile(id));
}

/**
 * A private image as a `data:` URL, for printed documents: the print window
 * receives only the page's HTML, and a `data:` URL travels inside it.
 */
export async function fetchFileDataUrl(id: string): Promise<string> {
  const file = await fetchFile(id);
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error(tr("common.files.openFailed")));
    reader.readAsDataURL(file);
  });
}

/** An identity photo on paper (35 x 45 mm) at 300 dots per inch. */
const PORTRAIT = { width: 413, height: 531 };

/**
 * A person's photo as a `data:` URL, cut to the shape of an identity photo and
 * as small as paper allows: a photo from a phone is several megabytes, and a
 * group has 50 of them.
 */
export async function fetchPortrait(id: string): Promise<string> {
  const picture = await createImageBitmap(await fetchFile(id));
  try {
    const { width, height } = PORTRAIT;
    const canvas = Object.assign(document.createElement("canvas"), PORTRAIT);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("No canvas to draw the photo on");
    context.fillStyle = "white";
    context.fillRect(0, 0, width, height);
    // Fills the frame. A tall photo loses more below than above, where the head is.
    const scale = Math.max(width / picture.width, height / picture.height);
    const [drawnWidth, drawnHeight] = [picture.width * scale, picture.height * scale];
    context.imageSmoothingQuality = "high";
    context.drawImage(picture, (width - drawnWidth) / 2, (height - drawnHeight) / 4, drawnWidth, drawnHeight);
    return canvas.toDataURL("image/jpeg", 0.85);
  } finally {
    picture.close();
  }
}

/**
 * Opens a private file (PDF or image) in a new tab. If the browser blocks the
 * tab, the file is downloaded instead; the current page is never left.
 */
export async function openFile(file: Pick<StoredFileSummary, "id" | "originalName">) {
  // Opened synchronously, inside the click, so popup blockers allow it.
  const tab = window.open("", "_blank");
  try {
    const url = await fetchFileUrl(file.id);
    if (tab) {
      tab.location.href = url;
    } else {
      const link = document.createElement("a");
      link.href = url;
      link.download = file.originalName;
      link.click();
    }
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (error) {
    tab?.close();
    toast.error(errorMessage(error, tr("common.files.openFailed")));
  }
}

/**
 * Shrinks an image in the browser to at most `maxSide` pixels and re-encodes
 * it as JPEG. Keeps uploads small; passports use a large maxSide so the
 * text stays readable.
 */
export function resizeImage(file: File, maxSide: number, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const source = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(source);
      const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error(tr("common.files.imageFailed")));
      ctx.fillStyle = "#ffffff"; // transparent PNGs get a white background, not black
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error(tr("common.files.imageFailed")))), "image/jpeg", quality);
    };
    img.onerror = () => {
      URL.revokeObjectURL(source);
      reject(new Error(tr("common.files.notImage")));
    };
    img.src = source;
  });
}

/** "passport.png" → "passport.jpg" after re-encoding as JPEG. */
export const asJpegName = (name: string) => `${name.replace(/\.[^.]*$/, "") || "image"}.jpg`;

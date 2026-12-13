import { apiFetch } from "./api";
import { API_URL } from "./config";

/**
 * Private files (passport scans, photos, attachments, logo).
 *
 * Files are uploaded first (POST /files) and the returned id is saved with
 * the record (customer, booking, settings). They are read with the user's
 * token (GET /files/:id) and shown through short-lived `blob:` URLs: a plain
 * <img src="https://api/..."> cannot send the Authorization header, and the
 * files are no longer public.
 */

export type FilePurpose = "customer_photo" | "customer_passport" | "booking_attachment" | "agency_logo";

/** What the API returns about a file. */
export interface StoredFileSummary {
  id: string;
  purpose: FilePurpose;
  originalName: string;
  mimeType: string;
  size: number;
  createdAt: string;
}

/** Same limit as the API (5 MB). */
export const MAX_FILE_BYTES = 5 * 1024 * 1024;
const TOO_LARGE = "حجم الملف يتجاوز 5 ميغابايت";

export const isPdf = (file: Pick<StoredFileSummary, "mimeType"> | null | undefined) => file?.mimeType === "application/pdf";

async function apiError(res: Response, fallback: string) {
  const body = await res.json().catch(() => null);
  return typeof body?.message === "string" ? body.message : fallback;
}

/** Uploads one file; throws an Error with an Arabic message on refusal. */
export async function uploadFile(file: Blob, purpose: FilePurpose, name: string): Promise<StoredFileSummary> {
  if (file.size > MAX_FILE_BYTES) throw new Error(TOO_LARGE);
  const body = new FormData();
  body.append("purpose", purpose);
  body.append("file", file, name);
  // No Content-Type header: the browser sets multipart/form-data with its boundary.
  const res = await apiFetch(`${API_URL}/files`, { method: "POST", body });
  if (!res.ok) throw new Error(await apiError(res, "تعذر رفع الملف. يرجى المحاولة مرة أخرى"));
  return res.json();
}

/** A `blob:` URL for a private file. The caller must URL.revokeObjectURL it when done. */
export async function fetchFileUrl(id: string): Promise<string> {
  const res = await apiFetch(`${API_URL}/files/${encodeURIComponent(id)}`);
  if (!res.ok) throw new Error(await apiError(res, "تعذر فتح الملف"));
  return URL.createObjectURL(await res.blob());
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
    alert(error instanceof Error ? error.message : "تعذر فتح الملف");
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
      if (!ctx) return reject(new Error("تعذرت معالجة الصورة"));
      ctx.fillStyle = "#ffffff"; // transparent PNGs get a white background, not black
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("تعذرت معالجة الصورة"))), "image/jpeg", quality);
    };
    img.onerror = () => {
      URL.revokeObjectURL(source);
      reject(new Error("الملف ليس صورة صالحة"));
    };
    img.src = source;
  });
}

/** "passport.png" → "passport.jpg" after re-encoding as JPEG. */
export const asJpegName = (name: string) => `${name.replace(/\.[^.]*$/, "") || "image"}.jpg`;

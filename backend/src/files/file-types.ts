import { later } from '../common/i18n/language.js';

/**
 * What may be uploaded, and how a file's real type is recognised.
 *
 * The type is detected from the first bytes of the content ("magic numbers"),
 * never from the file name or the browser's Content-Type, which the client
 * controls. SVG and HTML are never accepted: they can carry scripts.
 */

/** Why a file was uploaded. Decides the accepted types and who may read it. */
export const FILE_PURPOSES = ['customer_photo', 'customer_passport', 'customer_vaccine', 'booking_attachment', 'agency_logo'] as const;
export type FilePurpose = (typeof FILE_PURPOSES)[number];

/** 5 MB (product decision). Photos are shrunk in the browser well below this. */
export const MAX_FILE_BYTES = 5 * 1024 * 1024;

export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const DOCUMENT_TYPES = [...IMAGE_TYPES, 'application/pdf'] as const;

export const ALLOWED_TYPES: Record<FilePurpose, readonly string[]> = {
  customer_photo: IMAGE_TYPES,
  agency_logo: IMAGE_TYPES,
  customer_passport: DOCUMENT_TYPES,
  customer_vaccine: DOCUMENT_TYPES,
  booking_attachment: DOCUMENT_TYPES,
};

export const FILE_MESSAGES = {
  imagesOnly: later('الملف يجب أن يكون صورة بصيغة JPEG أو PNG أو WebP', 'Le fichier doit être une image JPEG, PNG ou WebP'),
  imagesOrPdf: later(
    'الملف يجب أن يكون صورة (JPEG أو PNG أو WebP) أو مستند PDF',
    'Le fichier doit être une image (JPEG, PNG ou WebP) ou un document PDF',
  ),
  tooLarge: later('حجم الملف يتجاوز 5 ميغابايت', 'Le fichier dépasse 5 Mo'),
  missing: later('يرجى اختيار ملف', 'Choisissez un fichier'),
  notFound: later('الملف غير موجود', 'Fichier introuvable'),
} as const;

const startsWith = (data: Buffer, bytes: number[], offset = 0) =>
  data.length >= offset + bytes.length && bytes.every((byte, i) => data[offset + i] === byte);
const ascii = (text: string) => [...text].map((char) => char.charCodeAt(0));

/** The MIME type of a supported file, or null for anything else. */
export function detectFileType(data: Buffer): string | null {
  if (startsWith(data, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (startsWith(data, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (startsWith(data, ascii('RIFF')) && startsWith(data, ascii('WEBP'), 8)) return 'image/webp';
  if (startsWith(data, ascii('%PDF-'))) return 'application/pdf';
  return null;
}

/**
 * The uploader's file name, made safe to store and show: no folders, no
 * control characters, at most 200 characters. Only ever displayed; files are
 * stored under a random key.
 */
export function cleanFileName(name: string | undefined): string {
  const base = (name ?? '').split(/[\\/]/).pop() ?? '';
  // eslint-disable-next-line no-control-regex
  const cleaned = base.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 200);
  return cleaned || 'file';
}

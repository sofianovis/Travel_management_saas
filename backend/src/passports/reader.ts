/**
 * Reads the passport in a photo: find the two machine-readable lines, cut
 * them out straight, read their text, check it. Everything happens on this
 * server; the model is a file of the project and nothing is downloaded.
 *
 * Heavy work (one to two seconds of processor time): only called from
 * reader.worker.ts, in its own thread.
 */
import { fileURLToPath } from 'node:url';
import sharp, { type Sharp } from 'sharp';
import { createWorker, PSM, type Worker as TextReader } from 'tesseract.js';
import { findMrzLines, readMrz, scoreLines, type MrzLines, type PhotoReading } from './mrz.js';
import { findZone, ZONE_IMAGE_WIDTH, type GreyImage, type Zone } from './zone.js';

/** backend/assets/passport-reader, from src/ as from dist/. */
const MODEL_DIR = fileURLToPath(new URL('../../assets/passport-reader', import.meta.url));
const MODEL = 'ocrb_int';

/**
 * Larger images are refused before they are decoded: a small file can hold a
 * gigantic picture. The browser sends at most 1600 pixels a side.
 */
const MAX_PIXELS = 40_000_000;

/** Width given to one character of the zone: what the model reads best. */
const CHAR_WIDTH = 42;
/** Room kept around the zone: a part of its length, and of the gap between its lines. */
const MARGIN_X = 1.06;
const MARGIN_Y = 2.5;

export async function openTextReader(): Promise<TextReader> {
  const reader = await createWorker(
    MODEL,
    1, // the neural engine, the only one the model is for
    { langPath: MODEL_DIR, gzip: false, cacheMethod: 'none' },
    // No dictionary: these lines are not words.
    { load_system_dawg: '0', load_freq_dawg: '0' },
  );
  await reader.setParameters({
    tessedit_char_whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789<',
    tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
    user_defined_dpi: '300',
    // Its remarks about each image would fill the server's log.
    debug_file: '/dev/null',
  });
  return reader;
}

/** The passport's data, or null when the photo shows no readable passport. `today` settles the century of the birth date. */
export async function readPassport(reader: TextReader, photo: Uint8Array, today = new Date()): Promise<PhotoReading | null> {
  // Turned as its own orientation mark says; a transparent picture gets a white page.
  const upright = await toGrey(sharp(photo, { limitInputPixels: MAX_PIXELS }).rotate().flatten({ background: '#fff' }));
  const sideways = await toGrey(fromGrey(upright).rotate(90));

  // The lines lie flat in one of the two: the better zone is read first.
  const candidates: { image: GreyImage; turned: number; zone: Zone }[] = [];
  for (const [image, turned] of [[upright, 0], [sideways, 90]] as const) {
    const zone = await locate(image);
    if (zone) candidates.push({ image, turned, zone });
  }
  candidates.sort((a, b) => b.zone.score - a.zone.score);

  let best: { lines: MrzLines; score: number; turn: number } | null = null;
  for (const { image, turned, zone } of candidates) {
    const strip = await cutOut(image, zone);
    // The zone is at the bottom of the page: found near the top, the photo is probably upside down.
    const turns = zone.centreY > image.height * 0.45 ? [0, 180] : [180, 0];
    for (const turn of turns) {
      const { data } = await reader.recognize(await fromGrey(strip).rotate(turn).png().toBuffer());
      const lines = findMrzLines(data.text);
      if (!lines) continue;
      const score = scoreLines(lines);
      if (!best || score > best.score) best = { lines, score, turn: turned + turn };
      // Three are enough to stop: the fourth covers a field we do not use.
      if (score >= 3) break;
    }
    if (best && best.score >= 3) break;
  }
  const reading = best && readMrz(best.lines, today);
  return reading && { reading, turn: best!.turn };
}

/** The zone, in the pixels of this image. */
async function locate(image: GreyImage): Promise<Zone | null> {
  const zone = findZone(await toGrey(fromGrey(image).resize({ width: ZONE_IMAGE_WIDTH })));
  if (!zone) return null;
  const scale = image.width / ZONE_IMAGE_WIDTH;
  return { ...zone, centreX: zone.centreX * scale, centreY: zone.centreY * scale, length: zone.length * scale, gap: zone.gap * scale };
}

/** The two lines alone: straight, at the size the model knows, dark on an even white. */
async function cutOut(image: GreyImage, zone: Zone): Promise<GreyImage> {
  const tilt = Math.atan(zone.slope);
  const straight = await toGrey(fromGrey(image).rotate((-tilt * 180) / Math.PI, { background: '#999' }));
  // Turning is around the middle of the image, whose canvas grows to hold the corners.
  const [fromX, fromY] = [zone.centreX - image.width / 2, zone.centreY - image.height / 2];
  const centreX = straight.width / 2 + fromX * Math.cos(tilt) + fromY * Math.sin(tilt);
  const centreY = straight.height / 2 - fromX * Math.sin(tilt) + fromY * Math.cos(tilt);

  const width = (zone.length / Math.cos(tilt)) * MARGIN_X;
  const height = zone.gap * MARGIN_Y;
  const left = Math.max(0, Math.round(centreX - width / 2));
  const top = Math.max(0, Math.round(centreY - height / 2));
  const strip = await toGrey(
    fromGrey(straight)
      .extract({ left, top, width: Math.min(straight.width - left, Math.round(width)), height: Math.min(straight.height - top, Math.round(height)) })
      .resize({ width: Math.round(44 * CHAR_WIDTH * MARGIN_X) }),
  );
  const even = await evenOut(strip);
  return toGrey(fromGrey(even).extend({ top: 30, bottom: 30, left: 30, right: 30, background: '#fff' }));
}

/**
 * Removes shadows and the passport's background pattern: each pixel is
 * compared with the average around it, not with the whole strip.
 */
async function evenOut(strip: GreyImage): Promise<GreyImage> {
  const around = await toGrey(fromGrey(strip).blur(24));
  // Half as bright as around becomes black; from 92 %, white. Values outside are cut by the array itself.
  const data = Uint8ClampedArray.from(strip.data, (value, i) => ((value / (around.data[i] + 1) - 0.5) / 0.42) * 255);
  return { ...strip, data: new Uint8Array(data.buffer) };
}

const fromGrey = ({ data, width, height }: GreyImage) => sharp(data, { raw: { width, height, channels: 1 } });

async function toGrey(image: Sharp): Promise<GreyImage> {
  const { data, info } = await image.toColourspace('b-w').raw().toBuffer({ resolveWithObject: true });
  // Three bytes per pixel instead of one would shift every measure without any error.
  if (info.channels !== 1) throw new Error(`Expected a grey image, got ${info.channels} channels`);
  return { data, width: info.width, height: info.height };
}

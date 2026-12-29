/**
 * The thread that reads passports. One message in (the photo's bytes), one
 * message out (WorkerAnswer), one photo at a time: passport-reader.service.ts
 * keeps the queue. It runs apart because finding and reading the lines keeps
 * a processor busy, and the API must keep answering meanwhile.
 */
import { parentPort } from 'node:worker_threads';
import sharp from 'sharp';
import type { PhotoReading } from './mrz.js';
import { openTextReader, readPassport } from './reader.js';

export type WorkerAnswer = { result: PhotoReading | null; /** Why the photo could not be opened, for the log. */ problem?: string };

// One processor and no kept images: other requests come first.
sharp.concurrency(1);
sharp.cache(false);

const port = parentPort!;
const textReader = openTextReader();

port.on('message', (photo: Uint8Array) => {
  void answer(photo).then((message) => port.postMessage(message));
});

async function answer(photo: Uint8Array): Promise<WorkerAnswer> {
  const reader = await textReader; // a failure here ends the thread, which the service reports
  try {
    return { result: await readPassport(reader, photo) };
  } catch (error) {
    // A damaged or gigantic picture: for the user, a photo that cannot be read.
    return { result: null, problem: error instanceof Error ? error.message : String(error) };
  }
}

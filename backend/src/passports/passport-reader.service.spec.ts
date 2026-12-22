import { EventEmitter } from 'node:events';
import { Logger } from '@nestjs/common';
import type { PhotoReading } from './mrz.js';
import { PassportReaderService, type ReaderThread } from './passport-reader.service.js';

/** Stands in for the reading thread: the test decides when and what it answers. */
class FakeThread extends EventEmitter {
  photos: Uint8Array[] = [];
  stopped = false;
  postMessage(photo: Uint8Array) { this.photos.push(photo); }
  unref() {}
  async terminate() { this.stopped = true; this.emit('exit', 1); return 1; }
}

class TestReader extends PassportReaderService {
  threads: FakeThread[] = [];
  protected override startThread() {
    this.threads.push(new FakeThread());
    return this.threads.at(-1) as unknown as ReaderThread;
  }
}

const photo = (n: number) => new Uint8Array([n]);
const reading = (number: string) => ({ reading: { passport: { value: number, trust: 'verified' } }, turn: 0 }) as PhotoReading;

describe('PassportReaderService', () => {
  let service: TestReader;
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    service = new TestReader();
  });
  afterEach(() => {
    service.onModuleDestroy();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('starts no thread before the first photo, then reads one photo at a time', async () => {
    expect(service.threads).toHaveLength(0);
    const first = service.read(photo(1));
    const second = service.read(photo(2));
    const [thread] = service.threads;
    expect(thread.photos).toEqual([photo(1)]);
    thread.emit('message', { result: reading('A') });
    expect(thread.photos).toEqual([photo(1), photo(2)]);
    thread.emit('message', { result: null });
    expect(await first).toEqual(reading('A'));
    expect(await second).toBeNull();
    expect(service.threads).toHaveLength(1);
  });

  it.each([
    ['crashes', (t: FakeThread) => t.emit('error', new Error('boom'))],
    ['stops', (t: FakeThread) => t.emit('exit', 1)],
    ['never answers', () => vi.advanceTimersByTime(30_000)],
  ])('when the thread %s, only that photo fails and the next gets a new thread', async (_, trouble) => {
    const lost = service.read(photo(1));
    const next = service.read(photo(2));
    trouble(service.threads[0]);
    await expect(lost).rejects.toMatchObject({ status: 500 });
    expect(service.threads).toHaveLength(2);
    service.threads[1].emit('message', { result: reading('B') });
    expect(await next).toEqual(reading('B'));
  });

  it('refuses more photos than it can read soon', async () => {
    const accepted = Array.from({ length: 11 }, (_, i) => service.read(photo(i))); // one being read, ten waiting
    expect(() => service.read(photo(99))).toThrow(expect.objectContaining({ status: 503 }));
    for (let i = 0; i < 11; i++) service.threads[0].emit('message', { result: null });
    await Promise.all(accepted);
  });

  it('stops the thread after five quiet minutes, and starts again when needed', async () => {
    const first = service.read(photo(1));
    service.threads[0].emit('message', { result: null });
    await first;
    vi.advanceTimersByTime(4 * 60_000);
    expect(service.threads[0].stopped).toBe(false);
    vi.advanceTimersByTime(60_000);
    expect(service.threads[0].stopped).toBe(true);
    const later = service.read(photo(2));
    service.threads[1].emit('message', { result: null });
    expect(await later).toBeNull();
  });
});

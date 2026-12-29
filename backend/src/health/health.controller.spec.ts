import { ServiceUnavailableException } from '@nestjs/common';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { PrismaService } from '../prisma/prisma.service.js';
import { HealthController } from './health.controller.js';

const filesDir = mkdtempSync(join(tmpdir(), 'elnouzalaa-health-'));
vi.mock('../config/env.js', () => ({ env: () => ({ FILES_DIR: filesDir }) }));
afterAll(() => rmSync(filesDir, { recursive: true, force: true }));

const controllerWith = (queryRaw: () => Promise<unknown>) => {
  const controller = new HealthController({ $queryRaw: queryRaw } as unknown as PrismaService);
  vi.spyOn(controller['logger'], 'error').mockImplementation(() => undefined);
  return controller;
};

describe('HealthController', () => {
  afterEach(() => vi.useRealTimers());

  it('is ready when the database answers and the files folder is writable', async () => {
    await expect(controllerWith(() => Promise.resolve([1])).ready()).resolves.toEqual({
      status: 'ok',
      checks: { database: true, files: true },
    });
  });

  it('answers 503 and names the failing part, without the reason', async () => {
    const error = await controllerWith(() => Promise.reject(new Error('password authentication failed for user x')))
      .ready()
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ServiceUnavailableException);
    expect((error as ServiceUnavailableException).getResponse()).toEqual({
      status: 'unavailable',
      checks: { database: false, files: true },
    });
  });

  it('does not wait forever for a database that never answers', async () => {
    vi.useFakeTimers();
    const ready = controllerWith(() => new Promise(() => undefined)).ready();
    const refused = expect(ready).rejects.toBeInstanceOf(ServiceUnavailableException);
    await vi.advanceTimersByTimeAsync(3_000);
    await refused;
  });

  it('stays live when the database is down', () => {
    expect(controllerWith(() => Promise.reject(new Error('down'))).live()).toEqual({ status: 'ok' });
  });
});

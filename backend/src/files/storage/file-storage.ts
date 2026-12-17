import { Injectable, NotFoundException } from '@nestjs/common';
import { createReadStream } from 'node:fs';
import { mkdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join, sep } from 'node:path';
import type { Readable } from 'node:stream';
import { randomUUID } from 'node:crypto';
import { FILE_MESSAGES } from '../file-types.js';

/**
 * Where file bytes live. The rest of the app only talks to this interface,
 * so the local folder can later be swapped for an S3-compatible bucket by
 * providing another implementation in FilesModule (roadmap step 16).
 *
 * Keys are `<agencyId>/<fileId>`: two UUIDs chosen by the server, never
 * anything typed by a user.
 */
export abstract class FileStorage {
  abstract put(key: string, data: Buffer): Promise<void>;
  /** Throws NotFoundException when the bytes are missing. */
  abstract read(key: string): Promise<Readable>;
  /** Missing files are ignored. */
  abstract remove(key: string): Promise<void>;
  /** Removes everything of one agency (agency deletion). */
  abstract removeAgency(agencyId: string): Promise<void>;
}

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const KEY_PATTERN = new RegExp(`^${UUID}/${UUID}$`, 'i');
const AGENCY_PATTERN = new RegExp(`^${UUID}$`, 'i');

/** Private folder on the server's disk (FILES_DIR). Not served by any static route. */
@Injectable()
export class LocalDiskStorage extends FileStorage {
  constructor(private readonly root: string) {
    super();
  }

  async put(key: string, data: Buffer) {
    const target = this.pathOf(key);
    await mkdir(dirname(target), { recursive: true });
    // Write then rename: a crash never leaves a half-written file under the real key.
    const temporary = `${target}.${randomUUID()}.tmp`;
    await writeFile(temporary, data, { flag: 'wx' });
    await rename(temporary, target);
  }

  async read(key: string): Promise<Readable> {
    const path = this.pathOf(key);
    try {
      await stat(path);
    } catch {
      throw new NotFoundException(FILE_MESSAGES.notFound());
    }
    return createReadStream(path);
  }

  async remove(key: string) {
    await rm(this.pathOf(key), { force: true });
  }

  async removeAgency(agencyId: string) {
    if (!AGENCY_PATTERN.test(agencyId)) throw new Error(`Invalid agency id for file storage: ${agencyId}`);
    await rm(join(this.root, agencyId), { recursive: true, force: true });
  }

  /** Defence in depth: keys are server-generated, but never let one escape the root. */
  private pathOf(key: string) {
    if (!KEY_PATTERN.test(key)) throw new Error(`Invalid file storage key: ${key}`);
    const path = join(this.root, ...key.split('/'));
    if (!path.startsWith(this.root + sep)) throw new Error(`File storage key escapes the root: ${key}`);
    return path;
  }
}

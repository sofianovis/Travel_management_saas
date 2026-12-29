import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { isUUID } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AuthUser } from '../common/auth/auth-user.js';
import { isAgencyAdmin } from '../common/auth/roles.js';
import { readScope } from '../common/auth/scope.js';
import { FileStorage } from './storage/file-storage.js';
import { ALLOWED_TYPES, FILE_MESSAGES, FilePurpose, IMAGE_TYPES, cleanFileName, detectFileType } from './file-types.js';
import { say } from '../common/i18n/language.js';

/** What the API returns about a file (never the storage key). */
export const FILE_SUMMARY = {
  id: true,
  purpose: true,
  originalName: true,
  mimeType: true,
  size: true,
  createdAt: true,
} as const satisfies Prisma.StoredFileSelect;

/** The records a file can be linked from (each link column is unique). */
const LINKS = {
  customerPhoto: { select: { id: true } },
  customerPassport: { select: { id: true } },
  customerMeningitis: { select: { id: true } },
  bookingAttachment: { select: { branchId: true } },
  agencyLogo: { select: { id: true } },
} as const satisfies Prisma.StoredFileSelect;

type Linked = Prisma.StoredFileGetPayload<{ select: typeof LINKS }>;
const isLinked = (file: Linked) =>
  Boolean(file.customerPhoto || file.customerPassport || file.customerMeningitis || file.bookingAttachment || file.agencyLogo);

/** Uploads not attached to any record after this long are deleted (abandoned forms). */
const ORPHAN_AGE_MS = 24 * 60 * 60 * 1000;

export interface FileLinkChange {
  /** Value for the record's link column: undefined = leave unchanged. */
  value: string | null | undefined;
  /** File that stops being used once the record is saved; pass to discard(). */
  replaced: string | null;
}

/** The file a link leaves behind: to discard once the record is saved. `value`: undefined when the link did not change. */
export const replacedFile = (value: string | null | undefined, stored: string | null) => (value === undefined || value === stored ? null : stored);

/**
 * Uploaded files: stored privately, readable only through GET /files/:id by
 * users of the same agency (and branch, for booking attachments).
 *
 * Lifecycle: the browser uploads first (POST /files) and gets an id; the
 * record (customer, booking, settings) is then saved with that id. Replaced
 * and deleted files are removed from storage; uploads never attached are
 * swept after 24 hours.
 */
@Injectable()
export class FilesService {
  private readonly logger = new Logger(FilesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: FileStorage,
  ) {}

  async upload(user: AuthUser, purpose: FilePurpose, file: { buffer: Buffer; originalname?: string }) {
    // The logo is part of the agency settings, which only admins may change.
    if (purpose === 'agency_logo' && !isAgencyAdmin(user)) {
      throw new ForbiddenException(say(
        'غير مصرح لك بهذه العملية. الصلاحية لمدير الوكالة فقط.',
        'Vous n’êtes pas autorisé à effectuer cette action. Elle est réservée à l’administrateur de l’agence.',
      ));
    }
    const saved = await this.store(user.agencyId, purpose, file.buffer, file.originalname, user.userId);
    void this.sweepOrphans(user.agencyId);
    return saved;
  }

  /**
   * Checks the content type and saves bytes plus metadata. Used by uploads
   * and by the one-off migration of the old base64 columns.
   */
  async store(agencyId: string, purpose: FilePurpose, buffer: Buffer, originalName: string | undefined, createdById: string | null) {
    const mimeType = detectFileType(buffer);
    if (!mimeType || !ALLOWED_TYPES[purpose].includes(mimeType)) {
      const imagesOnly = ALLOWED_TYPES[purpose] === IMAGE_TYPES;
      throw new BadRequestException(imagesOnly ? FILE_MESSAGES.imagesOnly() : FILE_MESSAGES.imagesOrPdf());
    }

    const id = randomUUID();
    const storageKey = `${agencyId}/${id}`;
    await this.storage.put(storageKey, buffer);
    try {
      return await this.prisma.storedFile.create({
        data: { id, agencyId, purpose, originalName: cleanFileName(originalName), mimeType, size: buffer.length, storageKey, createdById },
        select: FILE_SUMMARY,
      });
    } catch (error) {
      await this.storage.remove(storageKey);
      throw error;
    }
  }

  /**
   * The file and a stream of its bytes, if `user` may read it:
   * - same agency, always (other agencies' ids look like missing files);
   * - booking attachments: the booking's branch must be in the user's scope;
   * - not yet attached to a record: only the uploader or an agency admin.
   */
  async open(user: AuthUser, id: string) {
    const file = isUUID(id)
      ? await this.prisma.storedFile.findFirst({
          where: { id, agencyId: user.agencyId },
          select: { ...FILE_SUMMARY, storageKey: true, createdById: true, ...LINKS },
        })
      : null;
    if (!file || !this.mayRead(user, file)) throw new NotFoundException(FILE_MESSAGES.notFound());
    return { file, stream: await this.storage.read(file.storageKey) };
  }

  /**
   * Validates a file id sent with a record (customer photo, booking
   * attachment...) and works out what to store. `requested`: undefined = not
   * sent, null = remove the file, id = use that file. `current`: the record's
   * link column today (null when creating).
   */
  async prepareLink(
    agencyId: string,
    purpose: FilePurpose,
    requested: string | null | undefined,
    current: string | null,
  ): Promise<FileLinkChange> {
    if (requested === undefined || requested === current) return { value: undefined, replaced: null };
    if (requested !== null) {
      const file = await this.prisma.storedFile.findFirst({ where: { id: requested, agencyId, purpose }, select: LINKS });
      if (!file) throw new BadRequestException(say(
        'الملف المرفق غير موجود. يرجى رفعه من جديد',
        'Le fichier joint est introuvable. Envoyez-le de nouveau',
      ));
      if (isLinked(file)) throw new BadRequestException(say(
        'الملف المرفق مستخدم في سجل آخر. يرجى رفعه من جديد',
        'Le fichier joint est déjà utilisé ailleurs. Envoyez-le de nouveau',
      ));
    }
    return { value: requested, replaced: current };
  }

  /**
   * Deletes files a record no longer uses (after it was saved or deleted).
   * Never throws: the record change already happened; a leftover file is
   * logged and is not visible to anyone.
   */
  async discard(ids: (string | null | undefined)[]) {
    const wanted = ids.filter((id): id is string => Boolean(id));
    if (wanted.length === 0) return;
    try {
      const files = await this.prisma.storedFile.findMany({ where: { id: { in: wanted } }, select: { id: true, storageKey: true } });
      await this.prisma.storedFile.deleteMany({ where: { id: { in: files.map((f) => f.id) } } });
      await Promise.all(files.map((f) => this.storage.remove(f.storageKey)));
    } catch (error) {
      this.logger.error(`Could not discard files ${wanted.join(', ')}: ${String(error)}`);
    }
  }

  /** After an agency is deleted (its StoredFile rows cascade), removes its folder. */
  async removeAgencyFiles(agencyId: string) {
    try {
      await this.storage.removeAgency(agencyId);
    } catch (error) {
      this.logger.error(`Could not remove the files of agency ${agencyId}: ${String(error)}`);
    }
  }

  /** Deletes this agency's uploads that were never attached to a record. */
  async sweepOrphans(agencyId: string, now = new Date()) {
    try {
      const orphans = await this.prisma.storedFile.findMany({
        where: {
          agencyId,
          createdAt: { lt: new Date(now.getTime() - ORPHAN_AGE_MS) },
          customerPhoto: { is: null },
          customerPassport: { is: null },
          customerMeningitis: { is: null },
          bookingAttachment: { is: null },
          agencyLogo: { is: null },
        },
        select: { id: true },
        take: 100,
      });
      await this.discard(orphans.map((f) => f.id));
    } catch (error) {
      this.logger.warn(`Orphan sweep failed for agency ${agencyId}: ${String(error)}`);
    }
  }

  private mayRead(user: AuthUser, file: Linked & { createdById: string | null }) {
    if (file.bookingAttachment) {
      const scope = readScope(user); // 403 for staff without a branch, like bookings
      return !scope.branchId || scope.branchId === file.bookingAttachment.branchId;
    }
    if (isLinked(file)) return true; // customers and the logo are shared by the agency
    return file.createdById === user.userId || isAgencyAdmin(user);
  }
}

import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { cleanFileName, detectFileType } from './file-types.js';
import { FileStorage, LocalDiskStorage } from './storage/file-storage.js';
import { FilesService } from './files.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AuthUser } from '../common/auth/auth-user.js';

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10]);
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]);
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.from([0, 0, 0, 0]), Buffer.from('WEBPVP8 ')]);
const PDF = Buffer.from('%PDF-1.7\n');
const SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');

const AG = '11111111-1111-4111-8111-111111111111';
const FILE_ID = '22222222-2222-4222-8222-222222222222';

describe('detectFileType (by content, never by name)', () => {
  it('recognises JPEG, PNG, WebP and PDF', () => {
    expect(detectFileType(JPEG)).toBe('image/jpeg');
    expect(detectFileType(PNG)).toBe('image/png');
    expect(detectFileType(WEBP)).toBe('image/webp');
    expect(detectFileType(PDF)).toBe('application/pdf');
  });

  it('refuses SVG, HTML, executables and empty files', () => {
    expect(detectFileType(SVG)).toBeNull();
    expect(detectFileType(Buffer.from('<html><script></script></html>'))).toBeNull();
    expect(detectFileType(Buffer.from('MZ\x90\x00'))).toBeNull();
    expect(detectFileType(Buffer.alloc(0))).toBeNull();
  });
});

describe('cleanFileName', () => {
  it('keeps Arabic names, drops folders and control characters', () => {
    expect(cleanFileName('جواز سفر.pdf')).toBe('جواز سفر.pdf');
    expect(cleanFileName('C:\\Users\\x\\..\\scan.jpg')).toBe('scan.jpg');
    expect(cleanFileName('../../etc/passwd')).toBe('passwd');
    expect(cleanFileName('a\u0000b\nc.png')).toBe('abc.png');
    expect(cleanFileName('')).toBe('file');
    expect(cleanFileName('x'.repeat(500))).toHaveLength(200);
  });
});

describe('LocalDiskStorage', () => {
  let root: string;
  let storage: LocalDiskStorage;
  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'files-spec-'));
    storage = new LocalDiskStorage(root);
  });
  afterEach(() => rm(root, { recursive: true, force: true }));

  const readAll = async (stream: Readable) => {
    const chunks: Buffer[] = [];
    for await (const chunk of stream) chunks.push(chunk as Buffer);
    return Buffer.concat(chunks);
  };

  it('stores, reads back and removes a file, leaving no temporary file', async () => {
    await storage.put(`${AG}/${FILE_ID}`, PDF);
    expect(await readAll(await storage.read(`${AG}/${FILE_ID}`))).toEqual(PDF);
    expect(await readdir(join(root, AG))).toEqual([FILE_ID]);
    await storage.remove(`${AG}/${FILE_ID}`);
    await expect(storage.read(`${AG}/${FILE_ID}`)).rejects.toThrow(NotFoundException);
  });

  it('removes a whole agency folder', async () => {
    await storage.put(`${AG}/${FILE_ID}`, PDF);
    await storage.removeAgency(AG);
    expect(await readdir(root)).toEqual([]);
  });

  it('refuses any key that is not two server-generated UUIDs', async () => {
    for (const key of ['../secret', `${AG}/../../x`, `${AG}/${FILE_ID}/x`, 'a/b', `${AG}\\${FILE_ID}`]) {
      await expect(storage.put(key, PDF)).rejects.toThrow(/Invalid file storage key/);
    }
    await expect(storage.removeAgency('..')).rejects.toThrow(/Invalid agency id/);
  });
});

// ---------------------------------------------------------------------------

class MemoryStorage extends FileStorage {
  files = new Map<string, Buffer>();
  put = vi.fn(async (key: string, data: Buffer) => void this.files.set(key, data));
  read = vi.fn(async (key: string) => Readable.from([this.files.get(key) ?? Buffer.alloc(0)]));
  remove = vi.fn(async (key: string) => void this.files.delete(key));
  removeAgency = vi.fn(async () => undefined);
}

const user = (over: Partial<AuthUser> = {}): AuthUser => ({
  userId: 'u-emp', email: 'e@example.invalid', role: 'employee' as AuthUser['role'], isSystemAdmin: false,
  agencyId: AG, branchId: 'b1', rights: [], refundLimit: null, ...over,
});
const admin = user({ userId: 'u-admin', role: 'admin' as AuthUser['role'], branchId: null });

/** A StoredFile row as `open` selects it. */
const row = (over: object = {}) => ({
  id: FILE_ID, purpose: 'booking_attachment', originalName: 'تذكرة.pdf', mimeType: 'application/pdf', size: 9,
  createdAt: new Date(), storageKey: `${AG}/${FILE_ID}`, createdById: 'u-emp',
  customerPhoto: null, customerPassport: null, bookingAttachment: null, agencyLogo: null, ...over,
});

function setup(found: object | null = null) {
  const prisma = {
    storedFile: {
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({ id: data.id, mimeType: data.mimeType })),
      findFirst: vi.fn().mockResolvedValue(found),
      findMany: vi.fn().mockResolvedValue([]),
      deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
  };
  const storage = new MemoryStorage();
  const service = new FilesService(prisma as unknown as PrismaService, storage);
  return { prisma, storage, service };
}

describe('FilesService.upload', () => {
  it('stores under <agency>/<random id> with the type detected from the content', async () => {
    const { prisma, storage, service } = setup();
    const saved = await service.upload(user(), 'customer_passport', { buffer: PDF, originalname: 'passport.jpg' });
    const data = prisma.storedFile.create.mock.calls[0][0].data;
    expect(data).toMatchObject({ agencyId: AG, purpose: 'customer_passport', mimeType: 'application/pdf', originalName: 'passport.jpg', createdById: 'u-emp' });
    expect(data.storageKey).toBe(`${AG}/${saved.id}`);
    expect(storage.files.get(data.storageKey as string)).toEqual(PDF);
  });

  it('refuses content that is not an allowed type, whatever the name says', async () => {
    const { storage, service } = setup();
    await expect(service.upload(user(), 'customer_passport', { buffer: SVG, originalname: 'scan.jpg' })).rejects.toThrow(BadRequestException);
    // A photo must be an image: no PDF.
    await expect(service.upload(user(), 'customer_photo', { buffer: PDF, originalname: 'me.pdf' })).rejects.toThrow(BadRequestException);
    expect(storage.put).not.toHaveBeenCalled();
  });

  it('only agency admins may upload the logo', async () => {
    const { service } = setup();
    await expect(service.upload(user(), 'agency_logo', { buffer: PNG })).rejects.toThrow(ForbiddenException);
    await expect(service.upload(admin, 'agency_logo', { buffer: PNG })).resolves.toBeTruthy();
  });

  it('removes the bytes again if the database insert fails', async () => {
    const { prisma, storage, service } = setup();
    prisma.storedFile.create.mockRejectedValueOnce(new Error('db down'));
    await expect(service.upload(user(), 'customer_photo', { buffer: JPEG })).rejects.toThrow('db down');
    expect(storage.files.size).toBe(0);
  });
});

describe('FilesService.open (who may read a file)', () => {
  it('looks files up within the caller agency only, and rejects non-UUID ids', async () => {
    const { prisma, service } = setup(null);
    await expect(service.open(user(), FILE_ID)).rejects.toThrow(NotFoundException);
    expect(prisma.storedFile.findFirst.mock.calls[0][0].where).toEqual({ id: FILE_ID, agencyId: AG });
    await expect(service.open(user(), '../../etc/passwd')).rejects.toThrow(NotFoundException);
    expect(prisma.storedFile.findFirst).toHaveBeenCalledTimes(1);
  });

  it("booking attachments follow the booking's branch", async () => {
    const inB1 = row({ bookingAttachment: { branchId: 'b1' } });
    const inB2 = row({ bookingAttachment: { branchId: 'b2' } });
    await expect(setup(inB1).service.open(user(), FILE_ID)).resolves.toBeTruthy();
    await expect(setup(inB2).service.open(user(), FILE_ID)).rejects.toThrow(NotFoundException);
    await expect(setup(inB2).service.open(admin, FILE_ID)).resolves.toBeTruthy();
    await expect(setup(inB1).service.open(user({ branchId: null }), FILE_ID)).rejects.toThrow(ForbiddenException);
  });

  it('customer files and the logo are shared by the whole agency', async () => {
    const passport = row({ purpose: 'customer_passport', customerPassport: { id: 'c1' }, createdById: 'someone-else' });
    await expect(setup(passport).service.open(user({ branchId: 'b2' }), FILE_ID)).resolves.toBeTruthy();
    const vaccine = row({ purpose: 'customer_vaccine', customerMeningitis: { id: 'c1' }, createdById: 'someone-else' });
    await expect(setup(vaccine).service.open(user({ branchId: 'b2' }), FILE_ID)).resolves.toBeTruthy();
  });

  it('a file not yet attached to a record: only its uploader or an admin', async () => {
    const pending = row({ createdById: 'u-emp' });
    await expect(setup(pending).service.open(user(), FILE_ID)).resolves.toBeTruthy();
    await expect(setup(pending).service.open(user({ userId: 'u-other' }), FILE_ID)).rejects.toThrow(NotFoundException);
    await expect(setup(pending).service.open(admin, FILE_ID)).resolves.toBeTruthy();
  });
});

describe('FilesService.prepareLink (attaching a file to a record)', () => {
  const free = { customerPhoto: null, customerPassport: null, customerMeningitis: null, bookingAttachment: null, agencyLogo: null };

  it('not sent or unchanged: nothing to do', async () => {
    const { prisma, service } = setup();
    expect(await service.prepareLink(AG, 'customer_photo', undefined, 'old')).toEqual({ value: undefined, replaced: null });
    expect(await service.prepareLink(AG, 'customer_photo', 'old', 'old')).toEqual({ value: undefined, replaced: null });
    expect(prisma.storedFile.findFirst).not.toHaveBeenCalled();
  });

  it('a new file of this agency and purpose replaces the old one', async () => {
    const { prisma, service } = setup(free);
    expect(await service.prepareLink(AG, 'customer_photo', FILE_ID, 'old')).toEqual({ value: FILE_ID, replaced: 'old' });
    expect(prisma.storedFile.findFirst.mock.calls[0][0].where).toEqual({ id: FILE_ID, agencyId: AG, purpose: 'customer_photo' });
  });

  it('null removes the current file', async () => {
    const { service } = setup();
    expect(await service.prepareLink(AG, 'customer_photo', null, 'old')).toEqual({ value: null, replaced: 'old' });
  });

  it("refuses another agency's file, a wrong purpose, or a file already used elsewhere", async () => {
    await expect(setup(null).service.prepareLink(AG, 'customer_photo', FILE_ID, null)).rejects.toThrow(BadRequestException);
    const used = { ...free, customerPassport: { id: 'c9' } };
    await expect(setup(used).service.prepareLink(AG, 'customer_passport', FILE_ID, null)).rejects.toThrow(BadRequestException);
    const certificate = { ...free, customerMeningitis: { id: 'c9' } };
    await expect(setup(certificate).service.prepareLink(AG, 'customer_vaccine', FILE_ID, null)).rejects.toThrow(BadRequestException);
  });
});

describe('FilesService.discard', () => {
  it('deletes the rows and the bytes, and never throws', async () => {
    const { prisma, storage, service } = setup();
    prisma.storedFile.findMany.mockResolvedValueOnce([{ id: FILE_ID, storageKey: `${AG}/${FILE_ID}` }]);
    await service.discard([FILE_ID, null, undefined]);
    expect(prisma.storedFile.deleteMany).toHaveBeenCalledWith({ where: { id: { in: [FILE_ID] } } });
    expect(storage.remove).toHaveBeenCalledWith(`${AG}/${FILE_ID}`);

    prisma.storedFile.findMany.mockRejectedValueOnce(new Error('db down'));
    await expect(service.discard([FILE_ID])).resolves.toBeUndefined();
  });

  it('does nothing for an empty list', async () => {
    const { prisma, service } = setup();
    await service.discard([null, undefined]);
    expect(prisma.storedFile.findMany).not.toHaveBeenCalled();
  });
});

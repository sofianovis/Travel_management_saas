/**
 * Private file storage (roadmap step 7): upload checks, who may read a file,
 * attachment lifecycle, and the bytes on disk.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { inject } from 'vitest';
import { Api, Session, eventually, startApi } from './support/api.js';

const PDF = Buffer.from('%PDF-1.7\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF\n');
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64, 1)]);
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 2)]);
const SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');

let api: Api;
let admin: Session;
let adminB: Session;
let platform: Session;
let emp1: Session; // branch 1
let emp2: Session; // branch 2

async function upload(token: string | null, purpose: string | undefined, bytes: Buffer | null, name = 'file') {
  const form = new FormData();
  if (purpose !== undefined) form.append('purpose', purpose);
  if (bytes) form.append('file', new Blob([new Uint8Array(bytes)]), name);
  const res = await fetch(api.base + '/files', { method: 'POST', headers: token ? { Authorization: `Bearer ${token}` } : {}, body: form });
  const text = await res.text();
  let json: any;
  try { json = JSON.parse(text); } catch { json = text; }
  return { status: res.status, json };
}
async function download(token: string | null, id: string) {
  const res = await fetch(`${api.base}/files/${id}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  return { status: res.status, headers: res.headers, bytes: Buffer.from(await res.arrayBuffer()) };
}
const onDisk = (agencyId: string, fileId: string) => existsSync(join(inject('e2e').filesDir, agencyId, fileId));
const rowExists = async (id: string) => (await api.db.query('SELECT 1 FROM "StoredFile" WHERE id = $1', [id])).rowCount === 1;
const isArabic = (m: unknown) => typeof m === 'string' && /[؀-ۿ]/.test(m) && !/[a-z]{4,}/.test(m);

beforeAll(async () => {
  api = await startApi();
  admin = await api.registerAgency('files');
  adminB = await api.registerAgency('files-b');
  const b2 = await api.addBranch(admin);
  emp1 = await api.addStaff(admin, 'employee', admin.user.branchId);
  emp2 = await api.addStaff(admin, 'employee', b2);
  platform = await api.addStaff(admin, 'admin', admin.user.branchId);
  await api.makePlatformAdmin(platform);
});
afterAll(() => api?.stop());

describe('upload checks', () => {
  it('has no public folder and needs a session', async () => {
    expect((await fetch(api.base + '/uploads/anything.jpg')).status).toBe(404);
    expect((await upload(null, 'customer_photo', JPEG, 'a.jpg')).status).toBe(401);
  });

  it('checks content, size, purpose and role', async () => {
    const svg = await upload(emp1.token, 'customer_photo', SVG, 'photo.jpg');
    expect(svg.status).toBe(400);
    expect(isArabic(svg.json.message)).toBe(true);
    expect((await upload(emp1.token, 'customer_photo', PDF, 'x.pdf')).status).toBe(400);
    const big = await upload(emp1.token, 'customer_passport', Buffer.concat([PDF, Buffer.alloc(5 * 1024 * 1024)]), 'big.pdf');
    expect(big.status).toBe(413);
    expect(isArabic(big.json.message)).toBe(true);
    expect((await upload(emp1.token, 'virus', PDF, 'x.pdf')).status).toBe(400);
    expect((await upload(emp1.token, 'customer_passport', null)).status).toBe(400);
    expect((await upload(emp1.token, 'agency_logo', PNG, 'logo.png')).status).toBe(403);
  });
});

describe('a booking attachment', () => {
  let fileId: string;
  let bookingId: string;

  it('uploads, keeps the Arabic name, hides the storage key, stores bytes on disk', async () => {
    const res = await upload(emp1.token, 'booking_attachment', PDF, 'تذكرة سفر.pdf');
    expect(res.status).toBe(201);
    expect(res.json).toMatchObject({ mimeType: 'application/pdf', originalName: 'تذكرة سفر.pdf' });
    expect(res.json).not.toHaveProperty('storageKey');
    fileId = res.json.id;
    expect(onDisk(admin.user.agencyId, fileId)).toBe(true);
  });

  it('is readable by its uploader only, with safe headers, until attached', async () => {
    const own = await download(emp1.token, fileId);
    expect(own.status).toBe(200);
    expect(own.bytes.equals(PDF)).toBe(true);
    expect(own.headers.get('content-type')).toBe('application/pdf');
    expect(own.headers.get('cache-control')).toBe('private, no-store');
    expect(own.headers.get('x-content-type-options')).toBe('nosniff');
    expect(own.headers.get('content-disposition')).toContain("filename*=UTF-8''");
    expect((await download(emp2.token, fileId)).status).toBe(404);
    expect((await download(null, fileId)).status).toBe(401);
  });

  it("once attached, follows the booking's branch scope", async () => {
    const booking = (await api.post('/bookings', emp1.token, { customerName: 'عميل', type: 'flight', amount: 1000, attachmentFileId: fileId })).json;
    bookingId = booking.id;
    expect(booking.attachmentFile.id).toBe(fileId);
    expect((await download(emp1.token, fileId)).status).toBe(200);
    expect((await download(emp2.token, fileId)).status).toBe(404);
    expect((await download(admin.token, fileId)).status).toBe(200);
    expect((await download(adminB.token, fileId)).status).toBe(404);
  });

  it('cannot be attached twice', async () => {
    const res = await api.post('/bookings', emp1.token, { customerName: 'عميل 2', type: 'flight', amount: 1, attachmentFileId: fileId });
    expect(res.status).toBe(400);
  });

  it('is deleted with its booking', async () => {
    expect((await api.del(`/bookings/${bookingId}`, admin.token)).status).toBe(200);
    expect(await rowExists(fileId)).toBe(false);
    expect(onDisk(admin.user.agencyId, fileId)).toBe(false);
  });
});

describe('customer photo and passport', () => {
  it('attach, replace, clear and delete with the customer', async () => {
    const photo = (await upload(emp2.token, 'customer_photo', JPEG, 'me.jpg')).json;
    const passport = (await upload(emp2.token, 'customer_passport', PDF, 'passport.pdf')).json;
    const cust = await api.post('/customers', emp2.token, { name: 'عميل بملفات', photoFileId: photo.id, passportFileId: passport.id });
    expect(cust.status).toBe(201);
    expect(cust.json.photoFile.id).toBe(photo.id);
    const id = cust.json.id;

    // Customers are agency-wide; other agencies are not.
    expect((await download(emp1.token, passport.id)).status).toBe(200);
    expect((await download(adminB.token, passport.id)).status).toBe(404);

    const foreign = (await upload(adminB.token, 'customer_photo', JPEG, 'b.jpg')).json;
    expect((await api.patch(`/customers/${id}`, emp1.token, { photoFileId: foreign.id })).status).toBe(400);
    const wrongPurpose = (await upload(emp1.token, 'booking_attachment', JPEG, 'x.jpg')).json;
    expect((await api.patch(`/customers/${id}`, emp1.token, { photoFileId: wrongPurpose.id })).status).toBe(400);

    const photo2 = (await upload(emp1.token, 'customer_photo', JPEG, 'new.jpg')).json;
    expect((await api.patch(`/customers/${id}`, emp1.token, { photoFileId: photo2.id })).json.photoFile.id).toBe(photo2.id);
    expect(await rowExists(photo.id)).toBe(false);
    expect(onDisk(admin.user.agencyId, photo.id)).toBe(false);

    expect((await api.patch(`/customers/${id}`, emp1.token, { passportFileId: '' })).json.passportFile).toBeNull();
    expect(await rowExists(passport.id)).toBe(false);

    expect((await api.del(`/customers/${id}`, admin.token)).status).toBe(200);
    expect(await rowExists(photo2.id)).toBe(false);
  });
});

describe('agency logo, cleanup and agency delete', () => {
  it('admins set the logo; staff can display it', async () => {
    const logo = (await upload(admin.token, 'agency_logo', PNG, 'شعار.png')).json;
    const saved = await api.patch('/settings', admin.token, { logoFileId: logo.id });
    expect(saved.json.logoFile.id).toBe(logo.id);
    expect((await download(emp2.token, logo.id)).status).toBe(200);
  });

  it('sweeps uploads never attached within 24 hours', async () => {
    const orphan = (await upload(emp1.token, 'customer_passport', PDF, 'abandoned.pdf')).json;
    await api.db.query(`UPDATE "StoredFile" SET "createdAt" = now() - interval '2 days' WHERE id = $1`, [orphan.id]);
    await upload(emp1.token, 'customer_photo', JPEG, 'trigger.jpg');
    await eventually(async () => expect(await rowExists(orphan.id)).toBe(false));
    // The row goes first, then the file.
    await eventually(() => expect(onDisk(admin.user.agencyId, orphan.id)).toBe(false));
  });

  it("removes an agency's folder when the agency is deleted", async () => {
    await upload(adminB.token, 'customer_photo', JPEG, 'b2.jpg');
    const folder = join(inject('e2e').filesDir, adminB.user.agencyId);
    expect(existsSync(folder)).toBe(true);
    expect((await api.del(`/system-admin/agencies/${adminB.user.agencyId}`, platform.token)).status).toBe(200);
    expect(existsSync(folder)).toBe(false);
  });
});

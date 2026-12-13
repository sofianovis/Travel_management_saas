/**
 * One-off (roadmap step 7): copies the base64 images that used to live in
 * Postgres into private file storage and links them to their records.
 *
 *   npm run build && npm run files:migrate-inline            # do it
 *   npm run build && npm run files:migrate-inline -- --dry-run
 *
 * - Customer.personalPhotoData  → Customer.photoFile    (customer_photo)
 * - Customer.passportImageData  → Customer.passportFile (customer_passport)
 * - AgencySettings.logoUrl      → AgencySettings.logoFile (agency_logo)
 *
 * Safe to run again: only records without a linked file are touched. The old
 * columns are left as they are; a reviewed migration drops them in step 8.
 * Values that are not a valid JPEG/PNG/WebP image are reported and skipped.
 */
import 'dotenv/config';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FilesModule } from './files.module.js';
import { FilesService } from './files.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { FilePurpose } from './file-types.js';

const DATA_URL = /^data:image\/[a-z0-9.+-]+;base64,([A-Za-z0-9+/=]+)$/i;
const dryRun = process.argv.includes('--dry-run');
// Nest's logger only for errors and warnings; the report goes to the console.
const log = new Logger('MigrateInlineFiles');

/** The bytes of a data URL, or null for empty / non-image values. */
function decode(value: string | null): Buffer | null {
  const match = value ? DATA_URL.exec(value.trim()) : null;
  return match ? Buffer.from(match[1], 'base64') : null;
}

async function main() {
  const app = await NestFactory.createApplicationContext(FilesModule, { logger: ['error', 'warn'] });
  const prisma = app.get(PrismaService);
  const files = app.get(FilesService);
  const counts = { photos: 0, passports: 0, logos: 0, skipped: 0 };

  /** Stores one image; returns its file id, or null if it is not a valid image. */
  const save = async (agencyId: string, purpose: FilePurpose, data: Buffer, name: string, label: string) => {
    if (dryRun) {
      console.log(`[dry run] would store ${label} (${data.length} bytes)`);
      return null;
    }
    try {
      return (await files.store(agencyId, purpose, data, name, null)).id;
    } catch (error) {
      counts.skipped++;
      log.warn(`Skipped ${label}: ${error instanceof Error ? error.message : String(error)}`);
      return null;
    }
  };

  // The legacy columns are omitted globally; `select` asks for them explicitly.
  const customers = await prisma.customer.findMany({
    where: {
      OR: [
        { photoFileId: null, personalPhotoData: { startsWith: 'data:' } },
        { passportFileId: null, passportImageData: { startsWith: 'data:' } },
      ],
    },
    select: {
      id: true, agencyId: true, photoFileId: true, passportFileId: true,
      personalPhotoData: true, passportImageData: true, personalPhotoName: true, passportImageName: true,
    },
  });
  for (const c of customers) {
    const photo = c.photoFileId ? null : decode(c.personalPhotoData);
    const passport = c.passportFileId ? null : decode(c.passportImageData);
    const photoFileId = photo && (await save(c.agencyId, 'customer_photo', photo, c.personalPhotoName ?? 'photo.jpg', `photo of customer ${c.id}`));
    const passportFileId =
      passport && (await save(c.agencyId, 'customer_passport', passport, c.passportImageName ?? 'passport.jpg', `passport of customer ${c.id}`));
    if (photoFileId || passportFileId) {
      await prisma.customer.update({
        where: { id: c.id },
        data: { ...(photoFileId ? { photoFileId } : {}), ...(passportFileId ? { passportFileId } : {}) },
      });
      if (photoFileId) counts.photos++;
      if (passportFileId) counts.passports++;
    }
  }

  const settings = await prisma.agencySettings.findMany({
    where: { logoFileId: null, logoUrl: { startsWith: 'data:' } },
    select: { id: true, agencyId: true, logoUrl: true },
  });
  for (const s of settings) {
    const logo = decode(s.logoUrl);
    const logoFileId = logo && (await save(s.agencyId, 'agency_logo', logo, 'logo', `logo of agency ${s.agencyId}`));
    if (logoFileId) {
      await prisma.agencySettings.update({ where: { id: s.id }, data: { logoFileId } });
      counts.logos++;
    }
  }

  console.log(
    `${dryRun ? '[dry run] ' : ''}customers checked: ${customers.length}, agencies checked: ${settings.length}. ` +
      `Stored ${counts.photos} photos, ${counts.passports} passports, ${counts.logos} logos; skipped ${counts.skipped}.`,
  );
  await app.close();
}

main().catch((error: unknown) => {
  log.error(error instanceof Error ? (error.stack ?? error.message) : String(error));
  process.exitCode = 1;
});

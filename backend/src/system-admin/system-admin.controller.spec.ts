import { ArgumentMetadata, BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import { ActivityService } from '../activity/activity.service.js';
import { FilesService } from '../files/files.service.js';
import { Prisma } from '@prisma/client';
import { SystemAdminController } from './system-admin.controller.js';
import { SystemAdminService } from './system-admin.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { rolesGuardAllows } from '../common/auth/testing.js';
import { createValidationPipe } from '../common/validation/validation.pipe.js';
import { AgencyPlanDto, AgencySubscriptionDto } from './dto/agency-admin.dto.js';

function fakePrisma() {
  return {
    agency: {
      findMany: vi.fn().mockResolvedValue([]),
      findUnique: vi.fn().mockResolvedValue({ id: 'ag2' }),
      update: vi.fn(),
      delete: vi.fn(),
    },
    financeTransaction: { count: vi.fn().mockResolvedValue(0) },
    user: { findFirst: vi.fn() },
  };
}
const serviceWith = (db: ReturnType<typeof fakePrisma>) =>
  new SystemAdminService(
    db as unknown as PrismaService,
    { issueSession: vi.fn(() => ({ access_token: 'token' })) } as unknown as AuthService,
    { logAction: vi.fn().mockResolvedValue(null) } as unknown as ActivityService,
    filesService as unknown as FilesService,
  );
const filesService = { removeAgencyFiles: vi.fn().mockResolvedValue(undefined) };
beforeEach(() => filesService.removeAgencyFiles.mockClear());

describe('SystemAdminController access (through the global RolesGuard)', () => {
  const agencyAdmin = { role: 'admin' as const, isSystemAdmin: false, agencyId: 'ag1' };
  const platformOnly = [
    'getAgencies', 'setStatus', 'updatePlan', 'updateSubscription', 'impersonate', 'deleteAgency',
    'createAnnouncement', 'toggleAnnouncementStatus', 'deleteAnnouncement', 'updateSubscriptionPlan',
    'getInvoices', 'issueInvoice', 'updateInvoiceStatus',
  ];

  it('agency admins are refused everything but reading announcements and plans', () => {
    for (const method of platformOnly) expect(rolesGuardAllows(SystemAdminController, method, agencyAdmin)).toBe(false);
    expect(rolesGuardAllows(SystemAdminController, 'getAnnouncements', agencyAdmin)).toBe(true);
    expect(rolesGuardAllows(SystemAdminController, 'getPlans', agencyAdmin)).toBe(true);
  });

  it('the platform admin may call all of it', () => {
    for (const method of platformOnly) {
      expect(rolesGuardAllows(SystemAdminController, method, { role: 'superadmin', isSystemAdmin: true })).toBe(true);
    }
  });
});

describe('SystemAdminService', () => {
  it('never selects password hashes of agency admins', async () => {
    const db = fakePrisma();
    await serviceWith(db).getAllAgencies();
    const users = db.agency.findMany.mock.calls[0][0].include.users;
    expect(users.select).toEqual({ id: true, name: true, email: true, twoFactorEnabledAt: true });
  });

  it('404 for an unknown agency', async () => {
    const db = fakePrisma();
    db.agency.findUnique.mockResolvedValue(null);
    await expect(serviceWith(db).updateAgencyPlan('nope', 'pro')).rejects.toBeInstanceOf(NotFoundException);
    expect(db.agency.update).not.toHaveBeenCalled();
  });

  it("refuses to disable or delete the platform admin's own agency", async () => {
    const db = fakePrisma();
    await expect(serviceWith(db).setAgencyStatus('ag1', false, 'ag1')).rejects.toBeInstanceOf(BadRequestException);
    await expect(serviceWith(db).deleteAgency('ag1', 'ag1')).rejects.toBeInstanceOf(BadRequestException);
    expect(db.agency.delete).not.toHaveBeenCalled();
  });

  it('409 when subscription invoices still reference the agency', async () => {
    const db = fakePrisma();
    db.agency.delete.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('Foreign key constraint violated', { code: 'P2003', clientVersion: 'test' }),
    );
    await expect(serviceWith(db).deleteAgency('ag2', 'ag1')).rejects.toBeInstanceOf(ConflictException);
    // Nothing was deleted, so the agency's files stay too.
    expect(filesService.removeAgencyFiles).not.toHaveBeenCalled();
  });

  it('409 when the agency has journal entries: they must stay', async () => {
    const db = fakePrisma();
    db.financeTransaction.count.mockResolvedValue(3);
    await expect(serviceWith(db).deleteAgency('ag2', 'ag1')).rejects.toBeInstanceOf(ConflictException);
    expect(db.agency.delete).not.toHaveBeenCalled();
  });

  it("deleting an agency also removes its stored files", async () => {
    const db = fakePrisma();
    db.agency.delete.mockResolvedValue({ id: 'ag2' });
    await serviceWith(db).deleteAgency('ag2', 'ag1');
    expect(filesService.removeAgencyFiles).toHaveBeenCalledWith('ag2');
  });
});

describe('agency admin DTOs (system-admin page payloads)', () => {
  const pipe = createValidationPipe();
  const validate = (dto: new () => unknown, payload: unknown) =>
    pipe.transform(payload, { type: 'body', metatype: dto } as ArgumentMetadata);

  it('plan must be a known plan name', async () => {
    await expect(validate(AgencyPlanDto, { plan: 'pro' })).resolves.toEqual({ plan: 'pro' });
    await expect(validate(AgencyPlanDto, { plan: 'gold' })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('subscription end: a date, or null / "" to remove it; anything else is refused', async () => {
    await expect(validate(AgencySubscriptionDto, { subscriptionEnd: '2027-06-30' })).resolves.toEqual({
      subscriptionEnd: '2027-06-30',
    });
    await expect(validate(AgencySubscriptionDto, { subscriptionEnd: null })).resolves.toEqual({ subscriptionEnd: null });
    await expect(validate(AgencySubscriptionDto, { subscriptionEnd: '' })).resolves.toEqual({ subscriptionEnd: null });
    await expect(validate(AgencySubscriptionDto, { subscriptionEnd: 'next year' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(validate(AgencySubscriptionDto, {})).rejects.toBeInstanceOf(BadRequestException);
  });
});

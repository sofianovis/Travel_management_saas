import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { LookupsService } from './lookups.service.js';
import { LookupsController } from './lookups.controller.js';
import { PrismaService } from '../prisma/prisma.service.js';

const notFound = () =>
  new Prisma.PrismaClientKnownRequestError('No record was found for a delete.', { code: 'P2025', clientVersion: 'test' });

function fakePrisma() {
  const table = () => ({ findMany: vi.fn(), create: vi.fn((a: { data: object }) => a.data), delete: vi.fn() });
  return { airline: table(), hotel: table(), airport: table() };
}

describe('LookupsService', () => {
  it('stores only the real columns', async () => {
    const db = fakePrisma();
    const service = new LookupsService(db as unknown as PrismaService);
    await service.createHotel({ name: 'فندق', city: 'مكة' });
    expect(db.hotel.create).toHaveBeenCalledWith({ data: { name: 'فندق', city: 'مكة' } });
  });

  it('404 when deleting an unknown entry (was a 500)', async () => {
    const db = fakePrisma();
    db.airport.delete.mockRejectedValue(notFound());
    await expect(new LookupsService(db as unknown as PrismaService).deleteAirport('x')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('other database errors are not hidden', async () => {
    const db = fakePrisma();
    db.airline.delete.mockRejectedValue(new Error('connection lost'));
    await expect(new LookupsService(db as unknown as PrismaService).deleteAirline('x')).rejects.toThrow('connection lost');
  });
});

describe('LookupsController', () => {
  const service = { createAirline: vi.fn(), deleteHotel: vi.fn(), getAirports: vi.fn() };
  const controller = new LookupsController(service as unknown as LookupsService);

  it('only the platform admin may change the catalogues, agency admins included', () => {
    const agencyAdmin = { role: 'admin', isSystemAdmin: false };
    expect(() => controller.createAirline({ name: 'x', code: 'XX' }, agencyAdmin)).toThrow(ForbiddenException);
    expect(() => controller.deleteHotel('h1', agencyAdmin)).toThrow(ForbiddenException);
    expect(service.createAirline).not.toHaveBeenCalled();
    controller.createAirline({ name: 'x', code: 'XX' }, { role: 'superadmin', isSystemAdmin: true });
    expect(service.createAirline).toHaveBeenCalled();
  });

  it('everyone signed in can read them', () => {
    controller.getAirports();
    expect(service.getAirports).toHaveBeenCalled();
  });
});

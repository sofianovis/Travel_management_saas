import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateAirlineDto, CreateAirportDto, CreateHotelDto } from './dto/lookup.dto.js';
import { say } from '../common/i18n/language.js';

/** Prisma error code for "record to delete does not exist". */
const RECORD_NOT_FOUND = 'P2025';

/**
 * Platform-wide catalogues (not per agency): airlines, hotels and airports
 * offered in the bookings and Umrah forms. Managed by the platform admin.
 */
@Injectable()
export class LookupsService {
  constructor(private prisma: PrismaService) {}

  getAirlines() {
    return this.prisma.airline.findMany({ orderBy: { name: 'asc' } });
  }

  createAirline(dto: CreateAirlineDto) {
    return this.prisma.airline.create({ data: { name: dto.name, code: dto.code } });
  }

  deleteAirline(id: string) {
    return this.orNotFound(this.prisma.airline.delete({ where: { id } }), say('شركة الطيران غير موجودة', 'Compagnie aérienne introuvable'));
  }

  getHotels() {
    return this.prisma.hotel.findMany({ orderBy: { name: 'asc' } });
  }

  createHotel(dto: CreateHotelDto) {
    return this.prisma.hotel.create({ data: { name: dto.name, city: dto.city } });
  }

  deleteHotel(id: string) {
    return this.orNotFound(this.prisma.hotel.delete({ where: { id } }), say('الفندق غير موجود', 'Hôtel introuvable'));
  }

  getAirports() {
    return this.prisma.airport.findMany({ orderBy: { name: 'asc' } });
  }

  createAirport(dto: CreateAirportDto) {
    return this.prisma.airport.create({ data: { name: dto.name, code: dto.code } });
  }

  deleteAirport(id: string) {
    return this.orNotFound(this.prisma.airport.delete({ where: { id } }), say('المطار غير موجود', 'Aéroport introuvable'));
  }

  /** Turns Prisma's "record not found" on delete into a 404 instead of a 500. */
  private async orNotFound<T>(query: Promise<T>, message: string): Promise<T> {
    try {
      return await query;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === RECORD_NOT_FOUND) {
        throw new NotFoundException(message);
      }
      throw error;
    }
  }
}

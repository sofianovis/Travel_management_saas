import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class LookupsService {
  constructor(private prisma: PrismaService) {}

  // Airlines
  getAirlines() { return this.prisma.airline.findMany({ orderBy: { name: 'asc' } }); }

  createAirline(data: any) { return this.prisma.airline.create({ data }); }

  deleteAirline(id: string) { return this.prisma.airline.delete({ where: { id } }); }

  // Hotels
  getHotels() { return this.prisma.hotel.findMany({ orderBy: { name: 'asc' } }); }

  createHotel(data: any) { return this.prisma.hotel.create({ data }); }

  deleteHotel(id: string) { return this.prisma.hotel.delete({ where: { id } }); }

  // Airports
  getAirports() { return this.prisma.airport.findMany({ orderBy: { name: 'asc' } }); }

  createAirport(data: any) { return this.prisma.airport.create({ data }); }

  deleteAirport(id: string) { return this.prisma.airport.delete({ where: { id } }); }
}

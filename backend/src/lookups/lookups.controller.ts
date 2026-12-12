import { Body, Controller, Delete, Get, Param, Post } from '@nestjs/common';
import { LookupsService } from './lookups.service.js';
import { SystemAdminOnly } from '../common/auth/access.decorators.js';
import { CreateAirlineDto, CreateAirportDto, CreateHotelDto } from './dto/lookup.dto.js';

/** Any signed-in user can read the catalogues; only the platform admin changes them. */
@Controller('lookups')
export class LookupsController {
  constructor(private readonly lookupsService: LookupsService) {}

  @Get('airlines')
  getAirlines() {
    return this.lookupsService.getAirlines();
  }

  @SystemAdminOnly()
  @Post('airlines')
  createAirline(@Body() dto: CreateAirlineDto) {
    return this.lookupsService.createAirline(dto);
  }

  @SystemAdminOnly()
  @Delete('airlines/:id')
  deleteAirline(@Param('id') id: string) {
    return this.lookupsService.deleteAirline(id);
  }

  @Get('hotels')
  getHotels() {
    return this.lookupsService.getHotels();
  }

  @SystemAdminOnly()
  @Post('hotels')
  createHotel(@Body() dto: CreateHotelDto) {
    return this.lookupsService.createHotel(dto);
  }

  @SystemAdminOnly()
  @Delete('hotels/:id')
  deleteHotel(@Param('id') id: string) {
    return this.lookupsService.deleteHotel(id);
  }

  @Get('airports')
  getAirports() {
    return this.lookupsService.getAirports();
  }

  @SystemAdminOnly()
  @Post('airports')
  createAirport(@Body() dto: CreateAirportDto) {
    return this.lookupsService.createAirport(dto);
  }

  @SystemAdminOnly()
  @Delete('airports/:id')
  deleteAirport(@Param('id') id: string) {
    return this.lookupsService.deleteAirport(id);
  }
}

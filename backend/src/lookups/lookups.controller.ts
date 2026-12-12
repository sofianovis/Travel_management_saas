import { Body, Controller, Delete, Get, Param, Post, UseGuards } from '@nestjs/common';
import { LookupsService } from './lookups.service.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { assertSystemAdmin } from '../common/auth/roles.js';
import { CreateAirlineDto, CreateAirportDto, CreateHotelDto } from './dto/lookup.dto.js';

/** Any signed-in user can read the catalogues; only the platform admin changes them. */
@UseGuards(JwtAuthGuard)
@Controller('lookups')
export class LookupsController {
  constructor(private readonly lookupsService: LookupsService) {}

  @Get('airlines')
  getAirlines() {
    return this.lookupsService.getAirlines();
  }

  @Post('airlines')
  createAirline(@Body() dto: CreateAirlineDto, @CurrentUser() user: any) {
    assertSystemAdmin(user);
    return this.lookupsService.createAirline(dto);
  }

  @Delete('airlines/:id')
  deleteAirline(@Param('id') id: string, @CurrentUser() user: any) {
    assertSystemAdmin(user);
    return this.lookupsService.deleteAirline(id);
  }

  @Get('hotels')
  getHotels() {
    return this.lookupsService.getHotels();
  }

  @Post('hotels')
  createHotel(@Body() dto: CreateHotelDto, @CurrentUser() user: any) {
    assertSystemAdmin(user);
    return this.lookupsService.createHotel(dto);
  }

  @Delete('hotels/:id')
  deleteHotel(@Param('id') id: string, @CurrentUser() user: any) {
    assertSystemAdmin(user);
    return this.lookupsService.deleteHotel(id);
  }

  @Get('airports')
  getAirports() {
    return this.lookupsService.getAirports();
  }

  @Post('airports')
  createAirport(@Body() dto: CreateAirportDto, @CurrentUser() user: any) {
    assertSystemAdmin(user);
    return this.lookupsService.createAirport(dto);
  }

  @Delete('airports/:id')
  deleteAirport(@Param('id') id: string, @CurrentUser() user: any) {
    assertSystemAdmin(user);
    return this.lookupsService.deleteAirport(id);
  }
}

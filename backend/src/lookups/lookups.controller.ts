import { Controller, Get, Post, Delete, Body, Param, UseGuards, ForbiddenException } from '@nestjs/common';
import { LookupsService } from './lookups.service.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';

@UseGuards(JwtAuthGuard)
@Controller('lookups')
export class LookupsController {
  constructor(private readonly lookupsService: LookupsService) {}

  // Airlines
  @Get('airlines')
  getAirlines() {
    return this.lookupsService.getAirlines();
  }

  @Post('airlines')
  createAirline(@Body() data: any, @CurrentUser() user: any) {
    if (!user.isSystemAdmin) throw new ForbiddenException('Only System Admins can manage lookups');
    return this.lookupsService.createAirline(data);
  }

  @Delete('airlines/:id')
  deleteAirline(@Param('id') id: string, @CurrentUser() user: any) {
    if (user.role === 'employee' && !user.isSystemAdmin) throw new ForbiddenException('غير مصرح لك بالحذف. الصلاحية لمدير النظام فقط.');
    if (!user.isSystemAdmin) throw new ForbiddenException();
    return this.lookupsService.deleteAirline(id);
  }

  // Hotels
  @Get('hotels')
  getHotels() {
    return this.lookupsService.getHotels();
  }

  @Post('hotels')
  createHotel(@Body() data: any, @CurrentUser() user: any) {
    if (!user.isSystemAdmin) throw new ForbiddenException();
    return this.lookupsService.createHotel(data);
  }

  @Delete('hotels/:id')
  deleteHotel(@Param('id') id: string, @CurrentUser() user: any) {
    if (user.role === 'employee' && !user.isSystemAdmin) throw new ForbiddenException('غير مصرح لك بالحذف. الصلاحية لمدير النظام فقط.');
    if (!user.isSystemAdmin) throw new ForbiddenException();
    return this.lookupsService.deleteHotel(id);
  }

  // Airports
  @Get('airports')
  getAirports() {
    return this.lookupsService.getAirports();
  }

  @Post('airports')
  createAirport(@Body() data: any, @CurrentUser() user: any) {
    if (!user.isSystemAdmin) throw new ForbiddenException();
    return this.lookupsService.createAirport(data);
  }

  @Delete('airports/:id')
  deleteAirport(@Param('id') id: string, @CurrentUser() user: any) {
    if (user.role === 'employee' && !user.isSystemAdmin) throw new ForbiddenException('غير مصرح لك بالحذف. الصلاحية لمدير النظام فقط.');
    if (!user.isSystemAdmin) throw new ForbiddenException();
    return this.lookupsService.deleteAirport(id);
  }
}

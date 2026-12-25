import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { Needs } from '../common/auth/access.decorators.js';
import type { AuthUser } from '../common/auth/auth-user.js';
import { ListFlightsQueryDto, UmrahFlightDto } from './dto/umrah-flight.dto.js';
import { UmrahFlightsService } from './umrah-flights.service.js';

/** Flights are shared by the agency's branches, like the programmes that travel on them. */
@Controller('umrah/flights')
export class UmrahFlightsController {
  constructor(private readonly flights: UmrahFlightsService) {}

  /** With their planes, seats and programmes; of one season, or leaving from a day on. */
  @Get()
  findAll(@Query() query: ListFlightsQueryDto, @CurrentUser() user: AuthUser) {
    return this.flights.findAll(user.agencyId, query);
  }

  @Needs('umrah.manage')
  @Post()
  create(@Body() dto: UmrahFlightDto, @CurrentUser() user: AuthUser) {
    return this.flights.create(dto, user.agencyId);
  }

  /** The whole flight; its programmes follow. */
  @Needs('umrah.manage')
  @Put(':id')
  update(@Param('id') id: string, @Body() dto: UmrahFlightDto, @CurrentUser() user: AuthUser) {
    return this.flights.update(id, dto, user);
  }

  /** Only a flight no programme travels on (409 otherwise). */
  @Needs('record.delete')
  @Delete(':id')
  remove(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.flights.remove(id, user);
  }
}

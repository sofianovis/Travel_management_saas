import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { CustomersService } from './customers.service.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { AdminOnly } from '../common/auth/access.decorators.js';
import type { AuthUser } from '../common/auth/auth-user.js';
import { CreateCustomerDto, ListCustomersQueryDto, UpdateCustomerDto } from './dto/customer.dto.js';

/**
 * Customers are shared by the agency's branches (`branchId` only records where
 * they were added), so every role sees the whole agency's customer base.
 */
@Controller('customers')
export class CustomersController {
  constructor(private readonly service: CustomersService) {}

  @Post()
  create(@Body() dto: CreateCustomerDto, @CurrentUser() user: AuthUser) {
    // The branch is only used to file the activity-log entry.
    return this.service.create(dto, user.agencyId, user.branchId, user.userId);
  }

  /** One page of customers: `?page=&pageSize=&search=&type=`. */
  @Get()
  findPage(@Query() query: ListCustomersQueryDto, @CurrentUser() user: AuthUser) {
    return this.service.findPage(user.agencyId, query);
  }

  /** Every customer, light fields only, for pickers and name lookups on other pages. */
  @Get('summary')
  findSummary(@CurrentUser() user: AuthUser) {
    return this.service.findSummary(user.agencyId);
  }

  /** Counts for the customers page header. */
  @Get('stats')
  stats(@CurrentUser() user: AuthUser) {
    return this.service.stats(user.agencyId);
  }

  // Static routes above must stay before ':id'.

  @Get(':id')
  findOne(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.service.findOne(id, user.agencyId);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateCustomerDto, @CurrentUser() user: AuthUser) {
    return this.service.update(id, dto, user.agencyId);
  }

  @AdminOnly()
  @Delete(':id')
  remove(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.service.remove(id, user.agencyId);
  }
}

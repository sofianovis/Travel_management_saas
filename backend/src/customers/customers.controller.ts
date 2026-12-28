import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { CustomersService } from './customers.service.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { Needs } from '../common/auth/access.decorators.js';
import { SavedOnce } from '../common/saving/saved-once.js';
import type { AuthUser } from '../common/auth/auth-user.js';
import { CreateCustomerDto, CustomerMatchQueryDto, ListCustomersQueryDto, UpdateCustomerDto } from './dto/customer.dto.js';

/**
 * Customers are shared by the agency's branches (`branchId` only records where
 * they were added), so every role sees the whole agency's customer base.
 */
@Controller('customers')
export class CustomersController {
  constructor(private readonly service: CustomersService) {}

  @SavedOnce()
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

  /**
   * `?passport=&nin=&except=`: the customer already holding each number
   * (`{ passport, nin }`, each `{ id, name }` or null), for the form to warn
   * before saving. Saving refuses such a number anyway (409). With `name`,
   * `nameLatin`, `phone` and `dateOfBirth`, `similar` lists customers who look
   * like the same person: staff decide, nothing is refused.
   */
  @Get('match')
  findMatches(@Query() query: CustomerMatchQueryDto, @CurrentUser() user: AuthUser) {
    return this.service.findMatches(user.agencyId, query);
  }

  // Static routes above must stay before ':id'.

  @Get(':id')
  findOne(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.service.findOne(id, user.agencyId);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateCustomerDto, @CurrentUser() user: AuthUser) {
    return this.service.update(id, dto, user);
  }

  /** Only a customer without history (409 otherwise). */
  @Needs('record.delete')
  @Delete(':id')
  remove(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.service.remove(id, user.agencyId);
  }
}

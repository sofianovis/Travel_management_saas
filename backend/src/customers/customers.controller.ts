import { Body, Controller, Delete, ForbiddenException, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { CustomersService } from './customers.service.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { CreateCustomerDto, UpdateCustomerDto } from './dto/customer.dto.js';

@UseGuards(JwtAuthGuard)
@Controller('customers')
export class CustomersController {
  constructor(private readonly service: CustomersService) {}

  @Post()
  create(@Body() dto: CreateCustomerDto, @CurrentUser() user: any) {
    return this.service.create(dto, user.agencyId, user.branchId ?? null, user.userId);
  }

  // Customers are shared across the agency's branches for now (the table has
  // no branchId). Per-branch scoping is decided in the authorization step.
  @Get()
  findAll(@CurrentUser() user: any) {
    return this.service.findAll(user.agencyId);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @CurrentUser() user: any) {
    return this.service.findOne(id, user.agencyId);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateCustomerDto, @CurrentUser() user: any) {
    return this.service.update(id, dto, user.agencyId);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @CurrentUser() user: any) {
    // TODO(roadmap step 5): replace inline role checks with a RolesGuard.
    if (user.role === 'employee' && !user.isSystemAdmin) {
      throw new ForbiddenException('غير مصرح لك بالحذف. الصلاحية لمدير النظام فقط.');
    }
    return this.service.remove(id, user.agencyId);
  }
}

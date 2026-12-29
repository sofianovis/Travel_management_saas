import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post } from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { AdminOnly } from '../common/auth/access.decorators.js';
import { SavedOnce } from '../common/saving/saved-once.js';
import type { AuthUser } from '../common/auth/auth-user.js';
import { BranchesService } from './branches.service.js';
import { CreateBranchDto, UpdateBranchDto } from './dto/branch.dto.js';

/** The agency's branches: admins only. */
@AdminOnly()
@Controller('settings/branches')
export class BranchesController {
  constructor(private readonly service: BranchesService) {}

  @Get()
  findAll(@CurrentUser() user: AuthUser) {
    return this.service.findAll(user.agencyId);
  }

  @SavedOnce()
  @Post()
  create(@Body() dto: CreateBranchDto, @CurrentUser() user: AuthUser) {
    return this.service.create(user, dto);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateBranchDto, @CurrentUser() user: AuthUser) {
    return this.service.update(user, id, dto);
  }

  /** No new work in this branch; its records keep its name. */
  @SavedOnce()
  @Post(':id/close')
  @HttpCode(HttpStatus.OK)
  close(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.service.close(user, id);
  }

  @SavedOnce()
  @Post(':id/reopen')
  @HttpCode(HttpStatus.OK)
  reopen(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.service.reopen(user, id);
  }

  /** Only a branch that was never used; others are closed. */
  @Delete(':id')
  remove(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.service.remove(user, id);
  }
}

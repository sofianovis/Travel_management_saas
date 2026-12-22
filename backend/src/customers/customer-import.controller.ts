import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { Needs } from '../common/auth/access.decorators.js';
import type { AuthUser } from '../common/auth/auth-user.js';
import { CustomerImportService } from './customer-import.service.js';
import { CheckImportDto, ImportCustomersDto } from './dto/customer-import.dto.js';

/** Many customers at once, from passport photos or an Excel file. Needs the 'list.import' right. */
@Controller('customers/import')
export class CustomerImportController {
  constructor(private readonly service: CustomerImportService) {}

  /** For each line, who already holds its numbers, or looks like the same person. Saves nothing. */
  @Needs('list.import')
  @Post('check')
  @HttpCode(200)
  async check(@Body() dto: CheckImportDto, @CurrentUser() user: AuthUser) {
    return { rows: await this.service.check(user.agencyId, dto.rows) };
  }

  /** Saves the lines; the answer says what became of each one, in the same order. */
  @Needs('list.import')
  @Post()
  @HttpCode(200)
  async import(@Body() dto: ImportCustomersDto, @CurrentUser() user: AuthUser) {
    return { rows: await this.service.import(user, dto.source, dto.rows) };
  }
}

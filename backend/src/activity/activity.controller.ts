import { Body, Controller, Get, HttpCode, HttpStatus, Post, Query } from '@nestjs/common';
import { ActivityService } from './activity.service.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthUser } from '../common/auth/auth-user.js';
import { Needs } from '../common/auth/access.decorators.js';
import { readScope } from '../common/auth/scope.js';
import { ListActivityQueryDto, RecordExportDto, type ExportedList } from './dto/activity.dto.js';
import { later, say, type Text } from '../common/i18n/language.js';

const LIST_NAMES: Record<ExportedList, Text> = {
  customers: later('قائمة العملاء', 'la liste des clients'),
  bookings: later('قائمة الحجوزات', 'la liste des réservations'),
  finance: later('الحركات المالية', 'le journal financier'),
  manifest: later('قائمة المعتمرين', 'la liste des pèlerins'),
};

/**
 * Entries are written by the server when something happens (bookings,
 * finance, Umrah...). The former `POST /activity` let any logged-in user add
 * arbitrary lines to the audit trail; it was removed. The only line a page
 * may ask for is an export, which needs the right and says what was taken.
 */
@Controller('activity')
export class ActivityController {
  constructor(private readonly service: ActivityService) {}

  /** Admins: the whole agency, or the branch they pick; staff with the right: their branch. */
  @Needs('activity.read')
  @Get()
  findPage(@Query() query: ListActivityQueryDto, @CurrentUser() user: AuthUser) {
    return this.service.findPage(readScope(user, query.branchId), query);
  }

  /**
   * Asked by the page before it saves a list to a file: refused without the
   * 'list.export' right, logged otherwise. Someone who can read a list can
   * still copy it by hand; this keeps whole files from leaving unnoticed.
   */
  @Needs('list.export')
  @Post('exports')
  @HttpCode(HttpStatus.NO_CONTENT)
  recordExport(@Body() dto: RecordExportDto, @CurrentUser() user: AuthUser) {
    const name = LIST_NAMES[dto.list];
    this.service.record(user, 'تصدير قائمة', () =>
      say(
        `${name()}${dto.subject ? ` (${dto.subject})` : ''}: ${dto.rows} سطر`,
        `${name()}${dto.subject ? ` (${dto.subject})` : ''} : ${dto.rows} lignes`,
      ),
    );
  }
}

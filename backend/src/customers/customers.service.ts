import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ActivityService } from '../activity/activity.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateCustomerDto, UpdateCustomerDto } from './dto/customer.dto.js';

@Injectable()
export class CustomersService {
  private readonly logger = new Logger(CustomersService.name);

  constructor(
    private prisma: PrismaService,
    private activityService: ActivityService,
  ) {}

  async create(dto: CreateCustomerDto, agencyId: string, branchId: string | null, userId: string) {
    // Customer has no branchId / createdById columns: passing them made every
    // create fail (audit B6). Branch scoping for customers is a schema change
    // planned with the authorization step.
    const customer = await this.prisma.customer.create({
      data: { ...this.toData(dto), name: dto.name, agencyId },
    });

    this.activityService
      .logAction(userId, agencyId, branchId, 'عميل جديد', `تمت إضافة العميل ${customer.name}`)
      .catch((error: unknown) => this.logger.warn(`Activity log failed: ${String(error)}`));

    return customer;
  }

  findAll(agencyId: string) {
    // TODO(performance, roadmap step 14): paginate and stop returning images
    // and every transaction in the list response.
    return this.prisma.customer.findMany({
      where: { agencyId },
      include: { financeTransactions: true },
      orderBy: { joined: 'desc' },
    });
  }

  async findOne(id: string, agencyId: string) {
    const customer = await this.prisma.customer.findFirst({
      where: { id, agencyId },
      include: { financeTransactions: true },
    });
    if (!customer) throw new NotFoundException('العميل غير موجود');
    return customer;
  }

  async update(id: string, dto: UpdateCustomerDto, agencyId: string) {
    await this.assertExists(id, agencyId);
    return this.prisma.customer.update({
      where: { id },
      data: { ...this.toData(dto), name: dto.name },
    });
  }

  /**
   * Hard delete. The foreign keys are ON DELETE SET NULL, so the customer's
   * bookings, payments and pilgrim entries are kept but lose their link.
   * TODO(decision pending): block deletion when history exists, or soft-delete.
   */
  async remove(id: string, agencyId: string) {
    await this.assertExists(id, agencyId);
    return this.prisma.customer.delete({ where: { id } });
  }

  // ---------------------------------------------------------------------------

  /** Ensures the customer exists in this agency (404 otherwise, also for other agencies' ids). */
  private async assertExists(id: string, agencyId: string) {
    const found = await this.prisma.customer.findFirst({ where: { id, agencyId }, select: { id: true } });
    if (!found) throw new NotFoundException('العميل غير موجود');
  }

  /**
   * Maps a validated DTO to Prisma data. Every column is listed explicitly,
   * so a field added to the DTO by mistake can never reach the database.
   * `undefined` values are ignored by Prisma (field left unchanged).
   */
  private toData(dto: UpdateCustomerDto) {
    return {
      nameLatin: dto.nameLatin,
      firstName: dto.firstName,
      lastName: dto.lastName,
      firstNameLatin: dto.firstNameLatin,
      lastNameLatin: dto.lastNameLatin,
      phone: dto.phone,
      whatsapp: dto.whatsapp,
      email: dto.email,
      type: dto.type,
      tags: dto.tags,
      gender: dto.gender,
      address: dto.address,
      wilaya: dto.wilaya,
      bloodType: dto.bloodType,
      nationality: dto.nationality,
      dateOfBirth: dto.dateOfBirth,
      placeOfBirth: dto.placeOfBirth,
      nin: dto.nin,
      passport: dto.passport,
      passportIssue: dto.passportIssue,
      passportExpiry: dto.passportExpiry,
      mahramName: dto.mahramName,
      mahramRelation: dto.mahramRelation,
      healthIssues: dto.healthIssues,
      notes: dto.notes,
      familyId: dto.familyId,
      familyRelation: dto.familyRelation,
      passportImageName: dto.passportImageName,
      personalPhotoName: dto.personalPhotoName,
      personalPhotoData: dto.personalPhotoData,
      passportImageData: dto.passportImageData,
      // Plain objects for the JSON column (not class instances).
      followUps: dto.followUps?.map(({ id, text, date, isDone }) => ({ id, text, date, isDone })),
    } satisfies Prisma.CustomerUpdateInput;
  }
}

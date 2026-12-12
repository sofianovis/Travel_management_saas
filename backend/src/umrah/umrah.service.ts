import { Injectable, NotFoundException } from '@nestjs/common';
import { ActivityService } from '../activity/activity.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class UmrahService {
  constructor(private prisma: PrismaService, private activityService: ActivityService) {}

  create(data: any, agencyId: string, ) {
    const { prices, costs, ...rest } = data;
    if (prices) {
      rest.priceQuad = prices.quad;
      rest.priceTriple = prices.triple;
      rest.priceDouble = prices.double;
    }
    if (costs) {
      rest.costFlight = costs.flight;
      rest.costHotel = costs.hotel;
      rest.costVisa = costs.visa;
    }
    return this.prisma.umrahPackage.create({ data: { ...rest, agencyId } });
  }

  async findAll(agencyId: string, ) {
    const where: any = { agencyId };
    
    const pkgs = await this.prisma.umrahPackage.findMany({ 
      where,
      include: { pilgrims: true },
      orderBy: { departure: 'desc' }
    });
    return pkgs.map(p => ({
      ...p,
      prices: { quad: p.priceQuad, triple: p.priceTriple, double: p.priceDouble },
      costs: { flight: p.costFlight, hotel: p.costHotel, visa: p.costVisa }
    }));
  }

  async findOne(id: string, agencyId: string, ) {
    const where: any = { id, agencyId };
    
    const p = await this.prisma.umrahPackage.findFirst({ 
      where,
      include: { pilgrims: true } 
    });
  }

  update(id: string, data: any, agencyId: string) {
    const { prices, costs, ...rest } = data;
    if (prices) {
      rest.priceQuad = prices.quad;
      rest.priceTriple = prices.triple;
      rest.priceDouble = prices.double;
    }
    if (costs) {
      rest.costFlight = costs.flight;
      rest.costHotel = costs.hotel;
      rest.costVisa = costs.visa;
    }
    return this.prisma.umrahPackage.updateMany({ where: { id, agencyId }, data: rest });
  }

  remove(id: string, agencyId: string) {
    return this.prisma.umrahPackage.deleteMany({ where: { id, agencyId } });
  }

  async bookPackage(packageId: string, data: any, agencyId: string, userId?: string) {
    if(userId) this.activityService.logAction(userId, agencyId, null, "إضافة معتمر", `تمت إضافة المعتمر ${data.pilgrim.name} لبرنامج العمرة`).catch(()=>null);
    const pkg = await this.prisma.umrahPackage.findFirst({ where: { id: packageId, agencyId } });
    if (!pkg) throw new NotFoundException('Package not found');
    
    const createdPilgrims = [];
    for (const member of data.membersToBook) {
      const p = await this.prisma.pilgrim.create({
        data: {
          packageId,
          linkedCustomerId: data.customerId || undefined,
          name: member.name,
          dateOfBirth: member.dob,
          passport: member.passport,
          roomType: data.roomType,
          visaNumber: data.visaNumber,
          pricePaid: data.pricePerPerson || 0,
        }
      });
      createdPilgrims.push(p);
    }

    if (data.isPaid && data.amount > 0) {
      await this.prisma.financeTransaction.create({
        data: {
          id: `TRX-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          agencyId,
          
          type: 'دخل',
          date: new Date().toISOString().split('T')[0],
          category: 'مبيعات عمرة',
          amount: data.amount,
          method: 'Cash',
          status: 'مؤكد',
          ref: createdPilgrims.map(p => p.id).join(','),
          notes: `حجز مجموعة عمرة (${data.membersToBook.length} معتمرين) - رحلة: ${pkg.name}`,
          customerId: data.customerId || undefined,
        }
      });
    }

    return { success: true, pilgrims: createdPilgrims };
  }

  async addPilgrim(packageId: string, data: any, agencyId: string) {
    const pkg = await this.prisma.umrahPackage.findFirst({ where: { id: packageId, agencyId } });
    if (!pkg) throw new NotFoundException('Package not found');
    const pilgrim = await this.prisma.pilgrim.create({ data: { ...data, packageId } });
    if (data.pricePaid && data.pricePaid > 0) {
      await this.prisma.financeTransaction.create({
        data: {
          id: `TRX-${pilgrim.id}`,
          agencyId,
          
          type: 'دخل',
          date: new Date().toISOString().split('T')[0],
          category: 'مبيعات عمرة',
          amount: data.pricePaid,
          method: 'Cash',
          status: 'مؤكد',
          ref: pilgrim.id,
          notes: `دفعة معتمر تلقائية: ${pilgrim.name} (رحلة: ${pkg.name})`,
          customerId: pilgrim.linkedCustomerId || undefined,
        }
      });
    }
    return pilgrim;
  }

  
  async cancelBooking(packageId: string, data: any, agencyId: string, userId?: string) {
    const pkg = await this.prisma.umrahPackage.findFirst({ where: { id: packageId, agencyId } });
    if (!pkg) throw new NotFoundException('Package not found');

    const pilgrimId = data.pilgrimId;
    await this.prisma.pilgrim.delete({ where: { id: pilgrimId } });

    if (data.amountToRefund > 0) {
      await this.prisma.financeTransaction.create({
        data: {
          id: `TRX-REFUND-${Date.now()}`,
          agencyId,
          
          type: 'مصروف',
          date: new Date().toISOString().split('T')[0],
          category: 'إرجاع أموال',
          amount: data.amountToRefund,
          method: 'Cash',
          status: 'منجز',
          notes: `استرجاع أموال إلغاء حجز المعتمر ${data.pilgrimName || ''} - برنامج: ${pkg.name}`
        }
      });
    }

    if (userId) {
      this.activityService.logAction(userId, agencyId, null, 'إلغاء حجز', `إلغاء حجز المعتمر ${data.pilgrimName || ''} من برنامج ${pkg.name}`).catch(()=>null);
    }
    return { success: true };
  }

  async removePilgrim(packageId: string, pilgrimId: string, agencyId: string) {
    const pkg = await this.prisma.umrahPackage.findFirst({ where: { id: packageId, agencyId } });
    if (!pkg) throw new NotFoundException('Package not found');
    return this.prisma.pilgrim.delete({ where: { id: pilgrimId } });
  }

  async updatePilgrim(packageId: string, pilgrimId: string, data: any, agencyId: string) {
    const pkg = await this.prisma.umrahPackage.findFirst({ where: { id: packageId, agencyId } });
    if (!pkg) throw new NotFoundException('Package not found');
    return this.prisma.pilgrim.update({ where: { id: pilgrimId }, data });
  }
}

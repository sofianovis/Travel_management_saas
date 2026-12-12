const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function main() {
  await prisma.subscriptionPlan.upsert({
    where: { name: 'basic' },
    update: {},
    create: { name: 'basic', displayName: 'الباقة الأساسية', price: 50, maxBranches: 1, maxEmployees: 3, features: '["إدارة فرع واحد", "إدارة 3 موظفين", "حجوزات محدودة"]' }
  });
  await prisma.subscriptionPlan.upsert({
    where: { name: 'pro' },
    update: {},
    create: { name: 'pro', displayName: 'باقة المحترفين', price: 100, maxBranches: 3, maxEmployees: 10, features: '["إدارة 3 فروع", "إدارة 10 موظفين", "حجوزات لامحدودة", "تقارير متقدمة"]' }
  });
  await prisma.subscriptionPlan.upsert({
    where: { name: 'enterprise' },
    update: {},
    create: { name: 'enterprise', displayName: 'باقة الشركات', price: 250, maxBranches: 10, maxEmployees: 50, features: '["إدارة 10 فروع", "إدارة 50 موظف", "نظام الحسابات المالية", "دعم فني 24/7"]' }
  });
}
main().catch(console.error).finally(() => prisma.$disconnect());

const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  await prisma.airline.upsert({ where: { name: 'الخطوط الجوية الجزائرية' }, update: {}, create: { name: 'الخطوط الجوية الجزائرية', code: 'AH', logo: '' } });
  await prisma.airline.upsert({ where: { name: 'طيران ناس' }, update: {}, create: { name: 'طيران ناس', code: 'XY', logo: '' } });
  await prisma.airline.upsert({ where: { name: 'الخطوط السعودية' }, update: {}, create: { name: 'الخطوط السعودية', code: 'SV', logo: '' } });

  await prisma.airport.upsert({ where: { code: 'ALG' }, update: {}, create: { name: 'مطار هواري بومدين', code: 'ALG', city: 'الجزائر', country: 'الجزائر' } });
  await prisma.airport.upsert({ where: { code: 'JED' }, update: {}, create: { name: 'مطار الملك عبد العزيز', code: 'JED', city: 'جدة', country: 'السعودية' } });
  await prisma.airport.upsert({ where: { code: 'MED' }, update: {}, create: { name: 'مطار الأمير محمد بن عبد العزيز', code: 'MED', city: 'المدينة', country: 'السعودية' } });
  
  console.log("Lookups seeded successfully!");
}

main().catch(console.error).finally(() => prisma.$disconnect());

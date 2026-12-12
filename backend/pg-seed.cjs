require('dotenv').config();
const { Client } = require('pg');
const client = new Client({ connectionString: process.env.DATABASE_URL });
async function run() {
  await client.connect();
  
  const p1 = `INSERT INTO "SubscriptionPlan" (id, name, "displayName", price, "maxBranches", "maxEmployees", features, "isActive", "createdAt") VALUES ('id1', 'basic', 'الباقة الأساسية', 50, 1, 3, '["إدارة فرع واحد", "إدارة 3 موظفين", "حجوزات محدودة"]', true, NOW()) ON CONFLICT (name) DO NOTHING;`;
  const p2 = `INSERT INTO "SubscriptionPlan" (id, name, "displayName", price, "maxBranches", "maxEmployees", features, "isActive", "createdAt") VALUES ('id2', 'pro', 'باقة المحترفين', 100, 3, 10, '["إدارة 3 فروع", "إدارة 10 موظفين", "حجوزات لامحدودة"]', true, NOW()) ON CONFLICT (name) DO NOTHING;`;
  const p3 = `INSERT INTO "SubscriptionPlan" (id, name, "displayName", price, "maxBranches", "maxEmployees", features, "isActive", "createdAt") VALUES ('id3', 'enterprise', 'باقة الشركات', 250, 10, 50, '["إدارة 10 فروع", "إدارة 50 موظف", "دعم فني"]', true, NOW()) ON CONFLICT (name) DO NOTHING;`;
  
  await client.query(p1);
  await client.query(p2);
  await client.query(p3);
  await client.end();
  console.log('Seeded plans');
}
run().catch(console.error);

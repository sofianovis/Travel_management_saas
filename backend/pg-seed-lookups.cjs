require('dotenv').config();
const { Client } = require('pg');
const crypto = require('crypto');
const { v4: uuidv4 } = { v4: () => crypto.randomUUID() };

const client = new Client({ connectionString: process.env.DATABASE_URL });

async function run() {
  await client.connect();

  const airlines = [
    { name: 'الخطوط الجوية الجزائرية', code: 'AH' },
    { name: 'طيران ناس', code: 'XY' },
    { name: 'الخطوط السعودية', code: 'SV' }
  ];

  for (let a of airlines) {
    await client.query(`INSERT INTO "Airline" (id, name, code, logo, "createdAt") VALUES ($1, $2, $3, '', NOW()) ON CONFLICT (name) DO NOTHING`, [uuidv4(), a.name, a.code]);
  }

  const airports = [
    { name: 'مطار هواري بومدين', code: 'ALG', city: 'الجزائر', country: 'الجزائر' },
    { name: 'مطار الملك عبد العزيز', code: 'JED', city: 'جدة', country: 'السعودية' },
    { name: 'مطار الأمير محمد بن عبد العزيز', code: 'MED', city: 'المدينة', country: 'السعودية' }
  ];

  for (let a of airports) {
    await client.query(`INSERT INTO "Airport" (id, name, code, city, country, "createdAt") VALUES ($1, $2, $3, $4, $5, NOW()) ON CONFLICT (code) DO NOTHING`, [uuidv4(), a.name, a.code, a.city, a.country]);
  }

  await client.end();
  console.log('Seeded Lookups');
}
run().catch(console.error);

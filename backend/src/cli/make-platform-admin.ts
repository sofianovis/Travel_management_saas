/**
 * Makes an existing account the platform admin:
 *
 *   node dist/cli/make-platform-admin.js someone@example.com
 *
 * The API cannot do this on purpose, so a new installation needs it once:
 * register an agency on the website, then run this with its email. The
 * password is never typed on a command line.
 */
import 'dotenv/config';
import { PrismaService } from '../prisma/prisma.service.js';
import { Role } from '../common/auth/roles.js';

async function main() {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email) throw new Error('Usage: node dist/cli/make-platform-admin.js <email>');

  const prisma = new PrismaService();
  try {
    const user = await prisma.user.findUnique({ where: { email }, select: { id: true, role: true, isActive: true } });
    if (!user) throw new Error(`No account uses ${email}. Register an agency with it first.`);
    if (!user.isActive) throw new Error(`The account ${email} is deactivated.`);
    if (user.role === Role.SuperAdmin) return console.log(`${email} is already the platform admin.`);
    await prisma.user.update({ where: { id: user.id }, data: { role: Role.SuperAdmin } });
    console.log(`${email} is now a platform admin. Reload the website to see the platform pages.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

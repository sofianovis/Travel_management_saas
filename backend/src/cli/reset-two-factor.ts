/**
 * Turns two-step sign-in off for one account whose phone and recovery codes
 * are both lost, when nobody can do it from the website: mainly the platform
 * admin's own account (agency admins are reset from Staff, or by the platform
 * admin from the platform pages).
 *
 *   node dist/cli/reset-two-factor.js someone@example.com
 *
 * The account's open sign-ins end. The person signs in with the password
 * alone; the platform admin is then asked to set it up again at once.
 */
import 'dotenv/config';
import { PrismaService } from '../prisma/prisma.service.js';
import { resetTwoFactor } from '../auth/two-factor/two-factor.service.js';

async function main() {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email) throw new Error('Usage: node dist/cli/reset-two-factor.js <email>');

  const prisma = new PrismaService();
  try {
    const user = await prisma.user.findUnique({ where: { email }, select: { id: true, twoFactorEnabledAt: true } });
    if (!user) throw new Error(`No account uses ${email}.`);
    if (!user.twoFactorEnabledAt) return console.log(`Two-step sign-in is not on for ${email}: nothing changed.`);
    await resetTwoFactor(prisma, user.id);
    console.log(`Two-step sign-in is off for ${email}, and its sign-ins have ended. It can be set up again at the next sign-in.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

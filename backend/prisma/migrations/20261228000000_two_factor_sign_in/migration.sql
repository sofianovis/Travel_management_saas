-- Two-step sign-in (phase 1, piece 7).
--
-- After the password, a 6-digit code from a phone app (Google Authenticator
-- and the like). Optional for agency staff, mandatory for the platform admin.
-- The secret is stored encrypted; recovery codes only as keyed hashes.

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "twoFactorEnabledAt" TIMESTAMP(3),
ADD COLUMN     "twoFactorLastStep" INTEGER,
ADD COLUMN     "twoFactorSecret" TEXT;

-- Two-step sign-in can only be on with a secret to check the codes against.
ALTER TABLE "User" ADD CONSTRAINT "User_twoFactor_check" CHECK ("twoFactorEnabledAt" IS NULL OR "twoFactorSecret" IS NOT NULL);

-- CreateTable
CREATE TABLE "RecoveryCode" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RecoveryCode_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "RecoveryCode_userId_codeHash_key" ON "RecoveryCode"("userId", "codeHash");

-- AddForeignKey
ALTER TABLE "RecoveryCode" ADD CONSTRAINT "RecoveryCode_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- The platform admin must now use two-step sign-in: their open sign-ins end,
-- so the next one goes through setting it up.
UPDATE "RefreshToken" SET "revokedAt" = CURRENT_TIMESTAMP
WHERE "revokedAt" IS NULL AND "userId" IN (SELECT "id" FROM "User" WHERE "role" = 'superadmin');

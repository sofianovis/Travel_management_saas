-- Follow-up of each pilgrim (phase 2, piece 5, step A).
--
-- * Four steps: ONPO, insurance, Nusuk and visa, each with a state, a number,
--   a date and the person who changed it last. No row: not started.
-- * The visa was one word on the pilgrim. It moves to its step: 'at_embassy'
--   becomes sent, 'ready' and 'delivered' become done, 'rejected' becomes
--   refused. 'passport_received' was about the passport, not the visa: to do.
--   Nobody wrote when or by whom, so both stay empty.
-- * Each agency chooses which steps it follows; all start with the four.

-- CreateTable
CREATE TABLE "PilgrimStep" (
    "id" TEXT NOT NULL,
    "pilgrimId" TEXT NOT NULL,
    "step" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "number" TEXT,
    "date" DATE,
    "changedById" TEXT,

    CONSTRAINT "PilgrimStep_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PilgrimStep_pilgrimId_step_key" ON "PilgrimStep"("pilgrimId", "step");

-- AddForeignKey
ALTER TABLE "PilgrimStep" ADD CONSTRAINT "PilgrimStep_pilgrimId_fkey" FOREIGN KEY ("pilgrimId") REFERENCES "Pilgrim"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PilgrimStep" ADD CONSTRAINT "PilgrimStep_changedById_fkey" FOREIGN KEY ("changedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Same lists as FOLLOW_UP_STEPS and STEP_STATES in src/umrah/umrah-steps.ts
-- (db-guards.spec.ts compares them).
ALTER TABLE "PilgrimStep" ADD CONSTRAINT "PilgrimStep_step_check"
  CHECK ("step" IN ('onpo', 'insurance', 'nusuk', 'visa'));
ALTER TABLE "PilgrimStep" ADD CONSTRAINT "PilgrimStep_state_check"
  CHECK ("state" IN ('todo', 'sent', 'done', 'refused'));
-- A step still to do has no date yet.
ALTER TABLE "PilgrimStep" ADD CONSTRAINT "PilgrimStep_date_check"
  CHECK ("state" <> 'todo' OR "date" IS NULL);

INSERT INTO "PilgrimStep" ("id", "pilgrimId", "step", "state", "number")
SELECT gen_random_uuid()::text, "id", 'visa',
  CASE "visaStatus"
    WHEN 'at_embassy' THEN 'sent'
    WHEN 'ready' THEN 'done'
    WHEN 'delivered' THEN 'done'
    WHEN 'rejected' THEN 'refused'
    ELSE 'todo'
  END,
  "visaNumber"
FROM "Pilgrim"
WHERE "visaStatus" NOT IN ('pending', 'passport_received') OR "visaNumber" IS NOT NULL;

-- AlterTable
ALTER TABLE "Pilgrim" DROP CONSTRAINT "Pilgrim_visaStatus_check";
ALTER TABLE "Pilgrim" DROP COLUMN "visaNumber",
DROP COLUMN "visaStatus";

-- AlterTable
ALTER TABLE "AgencySettings" ADD COLUMN     "followUpSteps" TEXT[] DEFAULT ARRAY['onpo', 'insurance', 'nusuk', 'visa']::TEXT[];
ALTER TABLE "AgencySettings" ADD CONSTRAINT "AgencySettings_followUpSteps_check"
  CHECK ("followUpSteps" <@ ARRAY['onpo', 'insurance', 'nusuk', 'visa']::TEXT[]);

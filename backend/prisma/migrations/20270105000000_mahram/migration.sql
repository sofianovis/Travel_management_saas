-- Mahram: a person on the same trip (phase 2, piece 4, step B).
--
-- * A pilgrim can be linked to someone else on the same programme, with what
--   that person is to them. The API checks that both are on the same one.
-- * When the mahram withdraws, the link is cleared and the relation stays: it
--   tells staff that another one is to be chosen.
-- * Each agency chooses who its staff are warned about. Nothing is refused.
--
-- No pilgrim changes. The mahram typed on customers' files stays there and is
-- shown until someone on the trip is chosen.

-- AlterTable
ALTER TABLE "AgencySettings" ADD COLUMN     "mahramRule" TEXT NOT NULL DEFAULT 'women_minors';

-- AlterTable
ALTER TABLE "Pilgrim" ADD COLUMN     "mahramId" TEXT,
ADD COLUMN     "mahramRelation" TEXT;

-- CreateIndex
CREATE INDEX "Pilgrim_mahramId_idx" ON "Pilgrim"("mahramId");

-- AddForeignKey
ALTER TABLE "Pilgrim" ADD CONSTRAINT "Pilgrim_mahramId_fkey" FOREIGN KEY ("mahramId") REFERENCES "Pilgrim"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Same lists as MAHRAM_RULES and MAHRAM_RELATIONS in src/umrah/umrah-mahram.ts
-- (db-guards.spec.ts compares them).
ALTER TABLE "AgencySettings" ADD CONSTRAINT "AgencySettings_mahramRule_check" CHECK ("mahramRule" IN ('women_minors', 'minors', 'never'));
ALTER TABLE "Pilgrim" ADD CONSTRAINT "Pilgrim_mahramRelation_check" CHECK ("mahramRelation" IN (
  'husband', 'father', 'son', 'brother', 'grandfather', 'grandson', 'uncle', 'nephew', 'father_in_law', 'son_in_law',
  'mother', 'grandmother', 'sister', 'aunt', 'guardian', 'other'
));

-- Never oneself, and never a person without saying what they are.
ALTER TABLE "Pilgrim" ADD CONSTRAINT "Pilgrim_mahramId_check" CHECK ("mahramId" <> "id" AND "mahramRelation" IS NOT NULL OR "mahramId" IS NULL);

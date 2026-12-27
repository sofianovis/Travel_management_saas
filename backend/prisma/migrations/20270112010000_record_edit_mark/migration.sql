-- What each remembered edit left in the field (a hash). When something else
-- changed the field since (a payment, a cancellation, a flight), the line no
-- longer matches, and its name is not given (docs/SAVING.md, rule 2).
-- Lines written before this migration match nothing: they simply give no name.
ALTER TABLE "RecordEdit" ADD COLUMN "mark" TEXT NOT NULL DEFAULT '';
ALTER TABLE "RecordEdit" ALTER COLUMN "mark" DROP DEFAULT;

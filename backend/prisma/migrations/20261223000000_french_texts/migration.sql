-- Sentences the API writes and stores are read by colleagues using either
-- language (roadmap step 16, French). The existing columns stay in Arabic.
-- NULL: the text has no French version (names only, typed by staff, or
-- written before this migration), and the existing column is shown.
ALTER TABLE "ActivityLog" ADD COLUMN "detailsFr" TEXT;
ALTER TABLE "FinanceTransaction" ADD COLUMN "notesFr" TEXT;

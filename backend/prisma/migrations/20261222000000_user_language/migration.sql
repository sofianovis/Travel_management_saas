-- The language each user reads the app in (roadmap step 16, French).
-- NULL: never chosen; the browser's own choice applies (Arabic by default).
ALTER TABLE "User" ADD COLUMN "language" TEXT;

ALTER TABLE "User" ADD CONSTRAINT "User_language_check" CHECK ("language" IN ('ar', 'fr'));

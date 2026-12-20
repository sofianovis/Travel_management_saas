-- One customer per passport and per national number in an agency
-- (phase 1, piece 2).
--
-- The numbers are stored in one clean form, so the same document cannot be
-- entered twice behind spaces, dashes, lower case or Arabic-Indic digits.
-- The API cleans what is typed the same way (normalizeDocumentNumber in
-- src/common/validation/fields.ts). Customers without a passport or a
-- national number are still accepted: NULLs never collide.

-- 1. Clean the stored numbers: full-width characters and the spaces of any
--    kind become plain ones (NFKC), Arabic-Indic digits become 0-9, spaces,
--    dashes, dots, slashes and underscores go, letters become capitals.
--    A blank number becomes NULL.
UPDATE "Customer"
SET "passport" = NULLIF(upper(regexp_replace(
      translate(normalize("passport", NFKC), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789'),
      U&'[[:space:]./_\2010-\2015-]', '', 'g')), '')
WHERE "passport" IS NOT NULL;

UPDATE "Customer"
SET "nin" = NULLIF(upper(regexp_replace(
      translate(normalize("nin", NFKC), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789'),
      U&'[[:space:]./_\2010-\2015-]', '', 'g')), '')
WHERE "nin" IS NOT NULL;

-- 2. Nothing is merged or deleted here. If two files of an agency share a
--    number, or a number holds other characters, stop and list them: the
--    agency chooses the right file first (prisma/MIGRATIONS.md, "Duplicate
--    customers").
DO $$
DECLARE
  problems text;
BEGIN
  SELECT string_agg(format('%s %s, agency %s: %s customers', kind, number, agency, n), E'\n' ORDER BY agency, kind, number)
  INTO problems
  FROM (
    SELECT 'passport' AS kind, "passport" AS number, "agencyId" AS agency, count(*) AS n
    FROM "Customer" WHERE "passport" IS NOT NULL GROUP BY "agencyId", "passport" HAVING count(*) > 1
    UNION ALL
    SELECT 'NIN', "nin", "agencyId", count(*)
    FROM "Customer" WHERE "nin" IS NOT NULL GROUP BY "agencyId", "nin" HAVING count(*) > 1
    UNION ALL
    SELECT 'passport with other characters', "passport", "agencyId", 1
    FROM "Customer" WHERE "passport" !~ '^[A-Z0-9]+$'
    UNION ALL
    SELECT 'NIN with other characters', "nin", "agencyId", 1
    FROM "Customer" WHERE "nin" !~ '^[A-Z0-9]+$'
  ) AS found;
  IF problems IS NOT NULL THEN
    RAISE EXCEPTION E'Customer numbers to sort out before this migration (prisma/MIGRATIONS.md, "Duplicate customers"):\n%', problems;
  END IF;
END $$;

-- 3. Only the clean form can be stored (same pattern as DOCUMENT_NUMBER_PATTERN).
ALTER TABLE "Customer" ADD CONSTRAINT "Customer_passport_check" CHECK ("passport" ~ '^[A-Z0-9]+$');
ALTER TABLE "Customer" ADD CONSTRAINT "Customer_nin_check" CHECK ("nin" ~ '^[A-Z0-9]+$');

-- 4. One customer per number in an agency (@@unique in schema.prisma).
CREATE UNIQUE INDEX "Customer_agencyId_passport_key" ON "Customer"("agencyId", "passport");
CREATE UNIQUE INDEX "Customer_agencyId_nin_key" ON "Customer"("agencyId", "nin");

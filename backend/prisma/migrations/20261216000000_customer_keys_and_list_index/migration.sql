-- Roadmap step 14 (customers): stored codes become English keys; the page
-- shows Arabic labels from one map (frontend/src/lib/labels.ts).
--   type:   legacy 'عادي' (old schema default) -> 'Regular'
--   gender: 'ذكر' -> 'male', 'أنثى' -> 'female'
-- The CHECKs are dropped first so the rewrites are not refused, then
-- re-added with exactly the new values (db-guards.spec.ts checks them).
-- Also adds the index behind the paged list (agency, newest first).

ALTER TABLE "Customer" DROP CONSTRAINT "Customer_type_check";
ALTER TABLE "Customer" DROP CONSTRAINT "Customer_gender_check";

UPDATE "Customer" SET "type" = 'Regular' WHERE "type" = 'عادي';
UPDATE "Customer" SET "gender" = CASE "gender" WHEN 'ذكر' THEN 'male' WHEN 'أنثى' THEN 'female' END
  WHERE "gender" IN ('ذكر', 'أنثى');

ALTER TABLE "Customer" ALTER COLUMN "type" SET DEFAULT 'Regular';

ALTER TABLE "Customer" ADD CONSTRAINT "Customer_type_check"
  CHECK ("type" IN ('Regular', 'VIP', 'Corporate'));
ALTER TABLE "Customer" ADD CONSTRAINT "Customer_gender_check"
  CHECK ("gender" IN ('male', 'female'));

-- CreateIndex
CREATE INDEX "Customer_agencyId_joined_idx" ON "Customer"("agencyId", "joined");

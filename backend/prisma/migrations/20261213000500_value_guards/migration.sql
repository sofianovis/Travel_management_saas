-- Step 8 (audit Q2, first half): the database refuses values the API never
-- writes. Coded columns keep their current text values (Arabic for most);
-- English keys with Arabic labels only in the UI come with the page rewrites
-- (roadmap steps 12-14), so the pages are not rewritten twice.
--
-- Prisma does not model CHECK constraints: they live only here. Every list
-- must equal the matching DTO constant; src/common/validation/db-guards.spec.ts
-- fails when one side changes without the other. Changing a list means a new
-- migration that drops and re-adds the constraint.

-- 1. "" was stored for "not set" by the old pages: make it NULL.
UPDATE "Customer" SET "gender" = NULL WHERE btrim("gender") = '';
UPDATE "Customer" SET "bloodType" = NULL WHERE btrim("bloodType") = '';
UPDATE "GeneralBooking" SET "paymentMethod" = NULL WHERE btrim("paymentMethod") = '';
UPDATE "UmrahPackage" SET "departureTime" = NULL WHERE btrim("departureTime") = '';
UPDATE "UmrahPackage" SET "returnTime" = NULL WHERE btrim("returnTime") = '';

-- 2. Allowed values (NULL always passes a CHECK, so optional columns stay optional).
ALTER TABLE "User" ADD CONSTRAINT "User_role_check"
  CHECK ("role" IN ('superadmin', 'admin', 'branch_manager', 'employee'));

ALTER TABLE "Agency" ADD CONSTRAINT "Agency_plan_check"
  CHECK ("plan" IN ('basic', 'pro', 'enterprise'));

ALTER TABLE "Customer" ADD CONSTRAINT "Customer_type_check"
  CHECK ("type" IN ('Regular', 'VIP', 'Corporate', 'عادي'));
ALTER TABLE "Customer" ADD CONSTRAINT "Customer_gender_check"
  CHECK ("gender" IN ('ذكر', 'أنثى'));
ALTER TABLE "Customer" ADD CONSTRAINT "Customer_bloodType_check"
  CHECK ("bloodType" IN ('O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'));

ALTER TABLE "UmrahPackage" ADD CONSTRAINT "UmrahPackage_status_check"
  CHECK ("status" IN ('مسودة', 'مفتوح للتسجيل', 'مغلق', 'مكتمل'));
ALTER TABLE "UmrahPackage" ADD CONSTRAINT "UmrahPackage_departureTime_check"
  CHECK ("departureTime" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');
ALTER TABLE "UmrahPackage" ADD CONSTRAINT "UmrahPackage_returnTime_check"
  CHECK ("returnTime" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');

ALTER TABLE "Pilgrim" ADD CONSTRAINT "Pilgrim_visaStatus_check"
  CHECK ("visaStatus" IN ('قيد المعالجة', 'جواز مستلم', 'في السفارة', 'جاهزة', 'تم التسليم'));
ALTER TABLE "Pilgrim" ADD CONSTRAINT "Pilgrim_roomType_check"
  CHECK ("roomType" IN ('quad', 'triple', 'double'));

ALTER TABLE "FinanceTransaction" ADD CONSTRAINT "FinanceTransaction_type_check"
  CHECK ("type" IN ('دخل', 'مصروف'));
ALTER TABLE "FinanceTransaction" ADD CONSTRAINT "FinanceTransaction_method_check"
  CHECK ("method" IN ('Cash', 'CIB', 'BaridiMob', 'Bank Transfer', 'Cheque'));
ALTER TABLE "FinanceTransaction" ADD CONSTRAINT "FinanceTransaction_status_check"
  CHECK ("status" IN ('مؤكد', 'قيد المراجعة', 'منجز'));

ALTER TABLE "GeneralBooking" ADD CONSTRAINT "GeneralBooking_type_check"
  CHECK ("type" IN ('طيران', 'فندق', 'فيزا', 'نقل'));
ALTER TABLE "GeneralBooking" ADD CONSTRAINT "GeneralBooking_status_check"
  CHECK ("status" IN ('مؤكد', 'قيد الانتظار', 'ملغى', 'قيد المعالجة'));
ALTER TABLE "GeneralBooking" ADD CONSTRAINT "GeneralBooking_paymentStatus_check"
  CHECK ("paymentStatus" IN ('غير مدفوع', 'مدفوع جزئياً', 'مدفوع بالكامل'));
ALTER TABLE "GeneralBooking" ADD CONSTRAINT "GeneralBooking_paymentMethod_check"
  CHECK ("paymentMethod" IN ('نقداً', 'تحويل بنكي', 'بريدي موب', 'شيك'));

ALTER TABLE "TillShift" ADD CONSTRAINT "TillShift_status_check"
  CHECK ("status" IN ('OPEN', 'CLOSED'));

ALTER TABLE "StoredFile" ADD CONSTRAINT "StoredFile_purpose_check"
  CHECK ("purpose" IN ('customer_photo', 'customer_passport', 'booking_attachment', 'agency_logo'));

-- 3. At most one open till shift per user, even under two simultaneous
-- "open shift" requests (the service checks first; this closes the race).
CREATE UNIQUE INDEX "TillShift_one_open_per_user" ON "TillShift" ("userId") WHERE "status" = 'OPEN';

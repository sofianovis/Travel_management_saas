-- Step 8 (audit Q3): money columns from double precision to numeric(14,2), so
-- amounts and their sums are exact. Every stored value was a whole number of
-- dinars, so the conversion loses nothing (PostgreSQL rounds float8 -> numeric
-- to the column scale). Up to 999,999,999,999.99 DA per value.

-- AlterTable
ALTER TABLE "AgencySettings" ALTER COLUMN "monthlyTarget" SET DATA TYPE DECIMAL(14,2);

-- AlterTable
ALTER TABLE "UmrahPackage" ALTER COLUMN "priceQuad" SET DATA TYPE DECIMAL(14,2),
ALTER COLUMN "priceTriple" SET DATA TYPE DECIMAL(14,2),
ALTER COLUMN "priceDouble" SET DATA TYPE DECIMAL(14,2),
ALTER COLUMN "costFlight" SET DATA TYPE DECIMAL(14,2),
ALTER COLUMN "costHotel" SET DATA TYPE DECIMAL(14,2),
ALTER COLUMN "costVisa" SET DATA TYPE DECIMAL(14,2);

-- AlterTable
ALTER TABLE "Pilgrim" ALTER COLUMN "pricePaid" SET DATA TYPE DECIMAL(14,2);

-- AlterTable
ALTER TABLE "FinanceTransaction" ALTER COLUMN "amount" SET DATA TYPE DECIMAL(14,2),
ALTER COLUMN "cost" SET DATA TYPE DECIMAL(14,2);

-- AlterTable
ALTER TABLE "GeneralBooking" ALTER COLUMN "amount" SET DATA TYPE DECIMAL(14,2),
ALTER COLUMN "paidAmount" SET DATA TYPE DECIMAL(14,2),
ALTER COLUMN "cost" SET DATA TYPE DECIMAL(14,2);

-- AlterTable
ALTER TABLE "TillShift" ALTER COLUMN "startingCash" SET DATA TYPE DECIMAL(14,2),
ALTER COLUMN "actualEndingCash" SET DATA TYPE DECIMAL(14,2),
ALTER COLUMN "expectedEndingCash" SET DATA TYPE DECIMAL(14,2),
ALTER COLUMN "discrepancy" SET DATA TYPE DECIMAL(14,2);

-- AlterTable
ALTER TABLE "SubscriptionPlan" ALTER COLUMN "price" SET DATA TYPE DECIMAL(14,2);

-- AlterTable
ALTER TABLE "SubscriptionInvoice" ALTER COLUMN "amount" SET DATA TYPE DECIMAL(14,2);


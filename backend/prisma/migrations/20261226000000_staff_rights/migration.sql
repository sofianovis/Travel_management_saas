-- Rights per employee (phase 1, piece 3).
--
-- The role gives a list of rights (ROLE_RIGHTS in src/common/auth/rights.ts);
-- the admin may then tick or untick any of them for one person. While
-- "customRights" is false the role's defaults apply, so a right added in a
-- later version reaches everyone who was never customised. Admins always have
-- every right. Existing accounts keep working as before: their role's defaults.

ALTER TABLE "User" ADD COLUMN     "customRights" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "refundLimit" DECIMAL(14,2),
ADD COLUMN     "rights" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- Only known rights can be stored (the same list as RIGHTS; db-guards.spec.ts
-- compares them).
ALTER TABLE "User" ADD CONSTRAINT "User_rights_check" CHECK ("rights" <@ ARRAY[
  'price.discount', 'money.refund', 'expense.record', 'journal.all', 'booking.cost',
  'profit.view', 'umrah.manage', 'list.export', 'activity.read', 'entry.void', 'record.delete'
]::TEXT[]);

-- The most a person may give back in one day: an amount, never negative.
ALTER TABLE "User" ADD CONSTRAINT "User_refundLimit_check" CHECK ("refundLimit" >= 0);

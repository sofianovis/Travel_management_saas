-- "Import lists" (phase 2, piece 1, step C): create many customers at once from
-- passport photos or an Excel file. Branch managers have it by default, like
-- "list.export"; an admin ticks it for anyone else, including a manager whose
-- rights were already chosen one by one.
--
-- The CHECK lists exactly RIGHTS (src/common/auth/rights.ts; db-guards.spec.ts
-- compares them). No stored value changes.
ALTER TABLE "User" DROP CONSTRAINT "User_rights_check";
ALTER TABLE "User" ADD CONSTRAINT "User_rights_check" CHECK ("rights" <@ ARRAY[
  'price.discount', 'money.refund', 'expense.record', 'journal.all', 'booking.cost',
  'profit.view', 'umrah.manage', 'list.export', 'list.import', 'activity.read', 'entry.void', 'record.delete'
]::TEXT[]);

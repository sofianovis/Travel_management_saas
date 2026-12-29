import type { Right, Role } from "./api/types";
import { BRANCH_MANAGER_RIGHTS, EMPLOYEE_RIGHTS, RIGHTS } from "./api/values";

/**
 * Rights per staff member (phase 1, piece 3). The API decides and checks
 * every request; these helpers only hide what a person may not do, so they
 * do not meet a refusal.
 */

const isAdminRole = (role: Role) => role === "admin" || role === "superadmin";

/** The rights a role starts with; admins have them all. */
export function roleRights(role: Role): readonly Right[] {
  if (isAdminRole(role)) return RIGHTS;
  return role === "branch_manager" ? BRANCH_MANAGER_RIGHTS : EMPLOYEE_RIGHTS;
}

/** Whether the user may do this. A session saved before rights existed uses the role's defaults. */
export function can(user: { role: Role; rights?: readonly Right[] }, right: Right): boolean {
  return isAdminRole(user.role) || (user.rights ?? roleRights(user.role)).includes(right);
}

/** Message key of each right (`settings.staff.rightNames`): message keys cannot contain dots. */
export const RIGHT_MESSAGE_KEYS = {
  "price.discount": "priceDiscount",
  "deposit.waive": "depositWaive",
  "payment.extend": "paymentExtend",
  "banned.accept": "bannedAccept",
  "payment.cancel": "paymentCancel",
  "money.refund": "moneyRefund",
  "expense.record": "expenseRecord",
  "journal.all": "journalAll",
  "booking.cost": "bookingCost",
  "profit.view": "profitView",
  "umrah.manage": "umrahManage",
  "list.export": "listExport",
  "list.import": "listImport",
  "activity.read": "activityRead",
  "entry.void": "entryVoid",
  "record.delete": "recordDelete",
} as const satisfies Record<Right, string>;

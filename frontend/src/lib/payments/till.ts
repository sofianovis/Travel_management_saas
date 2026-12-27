import type { TillStatus } from "../api/types";

/**
 * Where cash recorded now is counted (docs/MONEY_WINDOWS.md):
 * - `open`: in the open till of the person who records it;
 * - `elsewhere`: in none, their till being open in another branch;
 * - `closed`: in none, and the agency uses tills;
 * - `unused`: the agency does not use tills, so there is nothing to say.
 */
export type TillState = "open" | "elsewhere" | "closed" | "unused";

/** `filedIn`: the branch the entry is filed in; undefined when it follows the till, whatever its branch (an admin on a booking). */
export function tillState({ shift, rule }: TillStatus, filedIn: string | null | undefined): TillState {
  if (shift) return filedIn === undefined || shift.branchId === filedIn ? "open" : "elsewhere";
  return rule === "none" ? "unused" : "closed";
}

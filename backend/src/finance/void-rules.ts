import { can, type Right } from '../common/auth/rights.js';
import { SHIFT_OPEN } from '../shifts/till.js';

/** What decides whether an entry can be cancelled. */
export interface VoidableEntry {
  source: string;
  type: string;
  status: string;
  createdById: string | null;
  branchId: string | null;
  shift: { status: string } | null;
}

/** Who asks, and the branch they may act in (undefined: all of the agency's). */
export interface Voider {
  userId: string;
  rights: readonly Right[];
  branch: string | undefined;
}

/**
 * Why an entry cannot be cancelled by this person; null when it can.
 *
 * - An entry typed on the finance page: with 'entry.void', until its till is closed.
 * - A customer's payment on a booking (decided 2026-12-27): by the person who
 *   recorded it while their till is open; after that, or for a colleague's,
 *   with 'payment.cancel'. A closed till keeps what was signed.
 * - Money given back is not cancelled: receiving it again is a new payment.
 */
export type VoidProblem = 'final' | 'refund' | 'closedTill' | 'entry.void' | 'payment.cancel';

export function voidProblem(entry: VoidableEntry, who: Voider): VoidProblem | null {
  const own = entry.createdById === who.userId;
  const open = entry.shift?.status === SHIFT_OPEN;
  if (entry.source === 'manual') {
    const visible = own || can(who, 'journal.all');
    if (!can(who, 'entry.void') || !visible || !inBranch(entry, who)) return 'entry.void';
    if (isFinal(entry)) return 'final';
    return entry.shift && !open ? 'closedTill' : null;
  }
  if (!(own && open) && !(can(who, 'payment.cancel') && inBranch(entry, who))) return 'payment.cancel';
  if (entry.type !== 'income') return 'refund';
  return isFinal(entry) ? 'final' : null;
}

const isFinal = ({ status }: Pick<VoidableEntry, 'status'>) => status === 'voided' || status === 'bounced';
const inBranch = ({ branchId }: Pick<VoidableEntry, 'branchId'>, { branch }: Pick<Voider, 'branch'>) => branch === undefined || branchId === branch;

import type { Departure } from "../api/types";
import { addDays } from "../format.ts";

/** Leaves today or tomorrow, and still owes money: the last moment to collect it. */
export const leavesUnpaid = ({ date, remaining }: Pick<Departure, "date" | "remaining">, today: string) => remaining > 0 && date <= addDays(today, 1);

/** Those first, then everyone by the day they leave; the API's order otherwise. */
export const travelOrder = <T extends Pick<Departure, "date" | "remaining">>(bookings: readonly T[], today: string): T[] =>
  [...bookings].sort((a, b) => Number(leavesUnpaid(b, today)) - Number(leavesUnpaid(a, today)) || a.date.localeCompare(b.date));

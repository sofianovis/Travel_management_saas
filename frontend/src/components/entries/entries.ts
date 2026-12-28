import { MoonStar, TicketPlus, UserPlus, Wallet, type LucideIcon } from "lucide-react";

export type Entry = "booking" | "umrah" | "payment" | "customer";

/** The four entries staff make most: on the home page, and behind the "+" of the phone's bottom bar. */
export const ENTRIES = [
  { entry: "booking", icon: TicketPlus },
  { entry: "umrah", icon: MoonStar },
  { entry: "payment", icon: Wallet },
  { entry: "customer", icon: UserPlus },
] as const satisfies ReadonlyArray<{ entry: Entry; icon: LucideIcon }>;

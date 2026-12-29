/**
 * How far a profit can be trusted (docs/SCREENS.md). Without their cost,
 * bookings make it look higher than it is:
 * - "exact": every booking has its cost;
 * - "atMost": some have none, so the real profit can only be lower;
 * - "unknown": no cost at all, so the "profit" would only be the sales.
 */
export type ProfitTrust = "exact" | "atMost" | "unknown";

/** `withoutCost`: how many bookings (or pilgrims) have no cost, or a part of it missing. */
export function profitTrust({ costs, withoutCost }: { costs: number; withoutCost: number }): ProfitTrust {
  if (withoutCost === 0) return "exact";
  return costs > 0 ? "atMost" : "unknown";
}

/** Green only for a gain that is certain. A loss is red even as "at most": the real one is worse. */
export function profitTone(trust: ProfitTrust, profit: number): "gain" | "loss" | "unsure" {
  if (trust === "unknown") return "unsure";
  if (profit < 0) return "loss";
  return trust === "exact" ? "gain" : "unsure";
}

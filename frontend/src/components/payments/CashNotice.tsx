"use client";

import { useState } from "react";
import { Vault } from "lucide-react";
import { useTranslations } from "use-intl";
import { useSessionUser } from "@/components/shell/SessionContext";
import { Button } from "@/components/ui/button";
import { isAgencyAdmin, useTillStatus } from "@/lib/api/queries";
import { tillState, type TillState } from "@/lib/payments/till";
import { cn } from "cn";
import { OpenTillDialog } from "./OpenTill";

/**
 * Where cash recorded in this window is counted. `filedIn`: the branch chosen
 * for an entry of the finance page; left out for a booking's money, filed in
 * the person's branch, or in the branch of their open till for an admin.
 */
export function useTill(filedIn?: string | null): { state: TillState | null; refused: boolean } {
  const user = useSessionUser();
  const { data } = useTillStatus();
  if (!data) return { state: null, refused: false };
  const branch = filedIn !== undefined ? filedIn : isAgencyAdmin(user) ? undefined : user.branchId;
  return { state: tillState(data, branch), refused: data.rule === "refuse" };
}

/** Under a payment method, when it is cash and no open till will count it: says so, and opens the till from there. */
export function CashNotice({ filedIn }: { filedIn?: string | null }) {
  const t = useTranslations("payments.till");
  const { state, refused } = useTill(filedIn);
  const [opening, setOpening] = useState(false);
  const missing = state === "closed" || state === "elsewhere";
  // The small window outlives the notice, which goes away as soon as the till is open.
  if (!missing && !opening) return null;
  return (
    <>
      {missing && (
        <div
          role={refused ? "alert" : "status"}
          className={cn(
            "flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2 text-xs",
            refused ? "border-red-200 bg-red-50 text-red-800" : "border-orange-200 bg-orange-50 text-orange-800",
          )}
        >
          <p className="min-w-48 flex-1">{t(refused ? `${state}Refused` : state)}</p>
          {/* One till per person: another one open must be closed first. */}
          {state === "closed" && (
            <Button type="button" size="sm" variant="outline" onClick={() => setOpening(true)}>
              <Vault aria-hidden /> {t("open")}
            </Button>
          )}
        </div>
      )}
      <OpenTillDialog open={opening} branchId={filedIn} onClose={() => setOpening(false)} />
    </>
  );
}

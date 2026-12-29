"use client";

import { useState } from "react";
import { ClipboardList } from "lucide-react";
import { useTranslations } from "use-intl";
import { CardCell, CardRow, CardTable, CardTableBody, CardTableHeader, CardTableStatus } from "@/components/data/CardTable";
import { ChoiceButtons } from "@/components/data/ChoiceButtons";
import { Day } from "@/components/data/Day";
import { Gap } from "@/components/finance/finance-utils";
import { useCan } from "@/components/shell/SessionContext";
import { TableHead } from "@/components/ui/table";
import { useFinanceDay } from "@/lib/api/queries";
import type { DayFigures, DayTill, FinanceDay } from "@/lib/api/types";
import { addDays, businessToday, isolated } from "@/lib/format";
import { useMoney } from "@/lib/i18n/use-money";
import { cn } from "cn";
import { Panel } from "./dashboard-utils";

const DAYS = ["today", "yesterday"] as const;

/**
 * "The day": what each person sold, collected and gave back, and the gap of
 * their till. Those who may see the whole journal see everyone; the others
 * only their own line (decided 2026-12-28).
 */
export function TeamDay() {
  const t = useTranslations("dashboard.day");
  const everyone = useCan()("journal.all");
  const [shown, setShown] = useState<(typeof DAYS)[number]>("today");
  const { data, isError } = useFinanceDay(shown === "today" ? undefined : addDays(businessToday(), -1));

  return (
    <Panel
      title={t(everyone ? "title" : "ownTitle")}
      icon={ClipboardList}
      tone="text-green-700"
      className="mb-8"
      aside={<ChoiceButtons label={t("choose")} options={DAYS.map((value) => ({ value, label: t(value) }))} value={shown} onChange={setShown} />}
    >
      <CardTable small={!everyone}>
        <CardTableHeader>
          {everyone && <TableHead>{t("employee")}</TableHead>}
          <TableHead>{t("sold")}</TableHead>
          <TableHead>{t("collected")}</TableHead>
          <TableHead>{t("givenBack")}</TableHead>
          <TableHead>{t("till")}</TableHead>
        </CardTableHeader>
        <CardTableBody>
          {!data?.lines.length ? (
            <CardTableStatus loading={!data && !isError} failed={isError} columns={5} rows={2} empty={t("empty")} />
          ) : (
            <>
              {data.lines.map((line) => (
                <CardRow key={line.employee?.id ?? "unknown"}>
                  {everyone && (
                    <CardCell layout="title" className="font-bold text-gray-900">
                      {line.employee ? isolated(line.employee.name) : t("unknown")}
                    </CardCell>
                  )}
                  <Figures figures={line} />
                  <CardCell label={t("till")}>
                    <Tills tills={line.tills} />
                  </CardCell>
                </CardRow>
              ))}
              {data.lines.length > 1 && <TotalRow total={data.total} />}
            </>
          )}
        </CardTableBody>
      </CardTable>
    </Panel>
  );
}

/** Sold, collected and given back: the same cells for a person and for the total. */
function Figures({ figures }: { figures: DayFigures }) {
  const t = useTranslations("dashboard.day");
  const money = useMoney();
  const amount = (value: number) => <p className={cn("whitespace-nowrap", value ? "font-bold text-gray-900" : "text-gray-500")}>{money(value)}</p>;
  return (
    <>
      <CardCell label={t("sold")}>
        {amount(figures.sales)}
        {figures.bookings > 0 && <p className="text-xs text-gray-600">{t("bookings", { count: figures.bookings })}</p>}
        {figures.toConfirm > 0 && <p className="text-xs text-orange-700">{t("toConfirm", { count: figures.toConfirm })}</p>}
      </CardCell>
      <CardCell label={t("collected")}>
        {amount(figures.collected)}
        {figures.waiting > 0 && <p className="text-xs text-orange-700">{t("waiting", { amount: money(figures.waiting) })}</p>}
      </CardCell>
      <CardCell label={t("givenBack")}>{amount(figures.givenBack)}</CardCell>
    </>
  );
}

function Tills({ tills }: { tills: DayTill[] }) {
  const t = useTranslations("dashboard.day");
  if (tills.length === 0) return <span className="text-gray-500">{t("noTill")}</span>;
  return (
    <ul className="space-y-1">
      {tills.map((till) => (
        <li key={till.id}>
          {till.gap === null ? (
            <span className="text-gray-600">
              {t("open")} <Day date={businessToday(new Date(till.openedAt))} />
            </span>
          ) : (
            <>
              <Gap value={till.gap} />
              {till.gapReason && <p className="max-w-60 text-xs text-gray-600 wrap-anywhere as-cards:ms-auto">{isolated(till.gapReason)}</p>}
            </>
          )}
        </li>
      ))}
    </ul>
  );
}

function TotalRow({ total }: { total: FinanceDay["total"] }) {
  const t = useTranslations("dashboard.day");
  return (
    <CardRow className="bg-muted">
      <CardCell layout="title" className="font-bold text-gray-900">
        {t("total")}
      </CardCell>
      <Figures figures={total} />
      <CardCell label={t("till")}>
        {total.missing > 0 && (
          <p>
            <Gap value={-total.missing} />
          </p>
        )}
        {total.extra > 0 && (
          <p>
            <Gap value={total.extra} />
          </p>
        )}
        {!total.missing && !total.extra && <span className="text-gray-500">—</span>}
      </CardCell>
    </CardRow>
  );
}

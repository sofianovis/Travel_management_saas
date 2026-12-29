"use client";

import { useId, useState, type ReactNode } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, ChevronDown, Download, Edit2, MessageCircle, Printer, TriangleAlert, UserPlus } from "lucide-react";
import { useTranslations } from "use-intl";
import { Day } from "@/components/data/Day";
import { MoreMenu } from "@/components/data/MoreMenu";
import { LateNote } from "@/components/payments/LateNote";
import { useCan } from "@/components/shell/SessionContext";
import { Button } from "@/components/ui/button";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { errorMessage } from "@/lib/api/client";
import type { FollowUpStep, UmrahPackageDetail } from "@/lib/api/types";
import { copyText } from "@/lib/clipboard";
import { profitTone, profitTrust } from "@/lib/finance/profit";
import { isolated, isolatedDay } from "@/lib/format";
import { tr } from "@/lib/i18n/browser";
import { useFlightText } from "@/lib/i18n/use-flight-text";
import { useMoney } from "@/lib/i18n/use-money";
import { usePriceList } from "@/lib/i18n/use-price-list";
import { useStayCity } from "@/lib/i18n/use-stay-city";
import { isComplete, type DocumentCheck } from "@/lib/umrah/documents";
import { cn } from "cn";
import { PackageStatusBadge, SeatsBar } from "./PackageTable";
import { exportManifestCsv, groupPhones, packageFinance } from "./umrah-utils";

type Files = ReadonlyMap<string, DocumentCheck[]>;

/** The list of pilgrims as a file; the API may refuse it (the 'list.export' right). */
async function exportManifest(pkg: UmrahPackageDetail, files: Files, followed: readonly FollowUpStep[]) {
  try {
    await exportManifestCsv(pkg, files, followed);
  } catch (error) {
    toast.error(errorMessage(error, tr("umrah.package.exportFailed")));
  }
}

async function copyPhones(pkg: UmrahPackageDetail) {
  const phones = groupPhones(pkg);
  if (phones.length === 0) return void toast.warning(tr("umrah.package.noPhones"));
  if (await copyText(phones.join(",")))
    toast.success(tr("umrah.package.phonesCopied", { count: phones.length }), { description: tr("umrah.package.phonesHelp") });
}

/**
 * The top of a programme's page, in two lines: what it is and what to do with
 * it, then its seats, files and money. The rest (prices, hotels, costs) opens
 * with a button, so the list under it starts on the first screen.
 */
export function ProgrammeTop({
  pkg,
  files,
  followed,
  onBook,
  onEdit,
  onPrintList,
  onIncomplete,
}: {
  pkg: UmrahPackageDetail;
  /** The documents of each pilgrim (packageFiles); empty when the agency asks for none. */
  files: Files;
  followed: readonly FollowUpStep[];
  onBook: () => void;
  /** Left out for those who may not change the programme. */
  onEdit?: () => void;
  onPrintList: () => void;
  /** Lists the pilgrims whose file is not complete. */
  onIncomplete: () => void;
}) {
  const t = useTranslations("umrah.package");
  const umrah = useTranslations("umrah");
  const common = useTranslations("common");
  const flights = useTranslations("umrahFlights");
  const can = useCan();
  const [open, setOpen] = useState(false);
  const details = useId();

  const money = packageFinance(pkg);
  const seeProfit = can("profit.view");
  const empty = pkg.pilgrims.length === 0;
  // A full programme still takes infants: the booking window says so.
  const blocked = pkg.status !== "open" ? umrah("blocked.closed") : null;

  return (
    <section className="mb-4 rounded-2xl border border-gray-100 bg-card px-4 py-3 shadow-sm md:px-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex min-w-0 flex-auto flex-wrap items-center gap-x-3 gap-y-1">
          <Button variant="ghost" size="icon-sm" asChild className="-ms-1">
            <Link href="/hajj-umrah" aria-label={t("all")} title={t("all")}>
              <ArrowLeft aria-hidden className="rtl:rotate-180" />
            </Link>
          </Button>
          <h1 className="min-w-0 text-xl font-bold text-gray-800">{pkg.name}</h1>
          <PackageStatusBadge status={pkg.status} />
          <Dates pkg={pkg} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" aria-expanded={open} aria-controls={details} onClick={() => setOpen(!open)}>
            {t("details")} <ChevronDown aria-hidden className={cn("transition-transform", open && "rotate-180")} />
          </Button>
          <MoreMenu label={t("more")}>
            {onEdit && (
              <DropdownMenuItem onSelect={onEdit}>
                <Edit2 aria-hidden /> {common("edit")}
              </DropdownMenuItem>
            )}
            <DropdownMenuItem disabled={empty} onSelect={onPrintList}>
              <Printer aria-hidden /> {t("print")}
            </DropdownMenuItem>
            {can("list.export") && (
              <DropdownMenuItem disabled={empty} onSelect={() => void exportManifest(pkg, files, followed)}>
                <Download aria-hidden /> {t("export")}
              </DropdownMenuItem>
            )}
            <DropdownMenuItem disabled={empty} onSelect={() => void copyPhones(pkg)}>
              <MessageCircle aria-hidden /> {t("copyPhones")}
            </DropdownMenuItem>
          </MoreMenu>
          <Button onClick={onBook} disabled={blocked !== null} title={blocked ?? undefined}>
            <UserPlus aria-hidden /> {t("book")}
          </Button>
        </div>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm">
        <div className="w-32">
          <SeatsBar taken={pkg.booked} seats={pkg.capacity} />
        </div>
        {/* The plane has fewer seats left than the programme. */}
        {pkg.freeSeats < pkg.capacity - pkg.booked && <p className="text-xs font-bold text-amber-800">{flights("left", { count: pkg.freeSeats })}</p>}
        <FilesSummary files={files} onIncomplete={onIncomplete} />
        <dl className="flex flex-wrap items-baseline gap-x-4 gap-y-1.5 md:ms-auto">
          <Figure label={t("revenue")} value={money.revenue} />
          <Figure label={t("collected")} value={money.collected} className="text-green-700" />
          <Figure label={t("outstanding")} value={money.outstanding}>
            {money.late > 0 && <LateNote amount={money.late} />}
          </Figure>
          {seeProfit && <ExpectedProfit money={money} onEnterCosts={onEdit} />}
        </dl>
      </div>

      <div id={details} hidden={!open} className="mt-3 space-y-3 border-t pt-3">
        <Facts pkg={pkg} />
        <PriceList pkg={pkg} />
        {seeProfit && (
          <dl className="flex flex-wrap items-baseline gap-x-2 text-sm">
            <Figure label={t("cost")} value={money.cost}>
              {money.withoutCost > 0 && <span className="text-orange-700">{t("withoutCost", { count: money.withoutCost })}</span>}
            </Figure>
          </dl>
        )}
      </div>
    </section>
  );
}

/** "20/02/2027 → 06/03/2027"; in words for screen readers. */
function Dates({ pkg }: { pkg: UmrahPackageDetail }) {
  const t = useTranslations("umrah.package");
  if (!pkg.departure) return null;
  const spoken = [t("departure", { value: isolatedDay(pkg.departure) }), pkg.returnDate && t("return", { value: isolatedDay(pkg.returnDate) })];
  return (
    <p className="text-sm text-gray-600">
      <span className="sr-only">{spoken.filter(Boolean).join(" · ")}</span>
      <span aria-hidden className="flex items-center gap-1.5">
        <Day date={pkg.departure} />
        {pkg.returnDate && (
          <>
            <ArrowRight className="size-3.5 text-gray-500 rtl:rotate-180" /> <Day date={pkg.returnDate} />
          </>
        )}
      </span>
    </p>
  );
}

function Facts({ pkg }: { pkg: UmrahPackageDetail }) {
  const t = useTranslations("umrah.package");
  const umrah = useTranslations("umrah");
  const cityOf = useStayCity();
  const flight = useFlightText();
  const facts = [
    umrah("season.name", { season: String(pkg.season) }),
    pkg.airline && isolated(pkg.airline),
    pkg.flight && flight.numbers(pkg.flight),
    ...pkg.stays.map((stay) => stay.hotel && t("stay", { city: cityOf(stay), value: isolated(stay.hotel) })),
    pkg.guideName && t("guide", { value: pkg.guideName }),
    pkg.infants > 0 && umrah("infants", { count: pkg.infants }),
  ];
  return <p className="text-sm text-gray-600">{facts.filter(Boolean).join(" · ")}</p>;
}

/** What the programme sells, per person: the rooms, then children and infants. */
function PriceList({ pkg }: { pkg: UmrahPackageDetail }) {
  const t = useTranslations("umrah.package");
  const money = useMoney();
  const { rooms, others } = usePriceList()(pkg);
  const prices = [...rooms, ...others];
  if (prices.length === 0) return null;
  return (
    <dl aria-label={t("prices")} className="flex flex-wrap gap-2 text-xs">
      {prices.map(({ label, price }) => (
        <div key={label} className="flex gap-1.5 rounded-lg border bg-muted/50 px-2 py-1">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="font-bold whitespace-nowrap">{money(price)}</dd>
        </div>
      ))}
    </dl>
  );
}

/** "15 incomplete files": one press lists them. */
function FilesSummary({ files, onIncomplete }: { files: Files; onIncomplete: () => void }) {
  const t = useTranslations("umrah.documents");
  if (files.size === 0) return null;
  const incomplete = [...files.values()].filter((checks) => !isComplete(checks)).length;
  if (incomplete === 0) return <p className="text-xs font-bold text-green-700">{t("allComplete")}</p>;
  return (
    <button
      type="button"
      onClick={onIncomplete}
      className="flex cursor-pointer items-center gap-1.5 rounded-sm py-1 text-sm font-bold text-orange-700 underline decoration-dotted underline-offset-4 outline-none hover:decoration-solid focus-visible:ring-2 focus-visible:ring-ring"
    >
      <TriangleAlert aria-hidden className="size-4" /> {t("toComplete", { count: incomplete })}
    </button>
  );
}

/** `children`: said after the amount. */
function Figure({ label, value, className, children }: { label: string; value: number | string; className?: string; children?: ReactNode }) {
  const money = useMoney();
  return (
    <div className="flex flex-wrap items-baseline gap-x-1.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={cn("font-bold whitespace-nowrap text-gray-900", className)}>{typeof value === "number" ? money(value) : value}</dd>
      {children && <dd className="text-xs">{children}</dd>}
    </div>
  );
}

const PROFIT_TONE = { gain: "text-green-700", loss: "text-red-700", unsure: undefined } as const;

/** Never a profit that only comes from missing costs. */
function ExpectedProfit({ money, onEnterCosts }: { money: ReturnType<typeof packageFinance>; onEnterCosts?: () => void }) {
  const t = useTranslations("umrah.package");
  const amount = useMoney();
  const trust = profitTrust({ costs: money.cost, withoutCost: money.withoutCost });
  if (trust !== "unknown") {
    return (
      <Figure
        label={t("profit")}
        value={trust === "exact" ? money.profit : t("atMost", { amount: amount(money.profit) })}
        className={PROFIT_TONE[profitTone(trust, money.profit)]}
      />
    );
  }
  return (
    <div className="flex flex-wrap items-baseline gap-x-1.5">
      <dt className="text-xs text-muted-foreground">{t("profit")}</dt>
      <dd className="font-bold text-orange-700">
        {onEnterCosts ? (
          <button
            type="button"
            className="rounded text-start underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            onClick={onEnterCosts}
          >
            {t("enterCosts")}
          </button>
        ) : (
          t("enterCosts")
        )}
      </dd>
    </div>
  );
}

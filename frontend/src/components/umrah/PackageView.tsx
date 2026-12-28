"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { ArrowLeft, Download, Edit2, MessageCircle, Printer, UserPlus } from "lucide-react";
import { useTranslations } from "use-intl";
import { LateNote } from "@/components/payments/LateNote";
import { PaymentDialog } from "@/components/payments/PaymentDialog";
import { useCan } from "@/components/shell/SessionContext";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { errorMessage } from "@/lib/api/client";
import { useAgencySettings, useUmrahPackage } from "@/lib/api/queries";
import type { FollowUpStep, Pilgrim, UmrahBooking, UmrahPackageDetail } from "@/lib/api/types";
import { copyText } from "@/lib/clipboard";
import { tr } from "@/lib/i18n/browser";
import { isolated, isolatedDay } from "@/lib/format";
import { useFlightText } from "@/lib/i18n/use-flight-text";
import { useMoney } from "@/lib/i18n/use-money";
import { usePriceList } from "@/lib/i18n/use-price-list";
import { useStayCity } from "@/lib/i18n/use-stay-city";
import { isComplete, packageFiles, type DocumentCheck } from "@/lib/umrah/documents";
import { askedNow } from "@/lib/payments/due";
import { profitTone, profitTrust } from "@/lib/finance/profit";
import { cn } from "cn";
import { ReadFailed } from "@/components/data/ReadFailed";
import { FollowUp } from "./follow-up/FollowUp";
import { Manifest, type FilesFilter } from "./Manifest";
import { OfferFormDialog } from "./OfferFormDialog";
import { InstalmentsDialog } from "./InstalmentsDialog";
import { PackageBookings } from "./PackageBookings";
import { PackageFormDialog } from "./PackageFormDialog";
import { PackageOffer } from "./PackageOffer";
import { Occupancy, PackageStatusBadge } from "./PackageTable";
import { Rooms } from "./rooms/Rooms";
import { TermsFormDialog } from "./TermsFormDialog";
import { UmrahBookingDialog } from "./UmrahBookingDialog";
import { WithdrawDialog } from "./WithdrawDialog";
import { PrintCentre } from "./print/PrintCentre";
import { UmrahPrint, type PrintJob } from "./print/UmrahPrint";
import { UMRAH_KEYS, exportManifestCsv, groupPhones, packageFinance } from "./umrah-utils";

/** One package: its money, offer, bookings, manifest and rooms. */
export function PackageView({ id }: { id: string }) {
  const t = useTranslations("umrah.package");
  const { data: pkg, error } = useUmrahPackage(id);

  return (
    <div>
      <Button variant="ghost" size="sm" asChild className="mb-4">
        <Link href="/hajj-umrah">
          <ArrowLeft aria-hidden className="rtl:rotate-180" /> {t("all")}
        </Link>
      </Button>
      {pkg ? (
        <PackageContent pkg={pkg} />
      ) : error ? (
        <ReadFailed error={error} className="rounded-2xl border bg-card py-16">
          {errorMessage(error, t("loadFailed"))}
        </ReadFailed>
      ) : (
        <div className="space-y-6">
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-80 w-full" />
        </div>
      )}
    </div>
  );
}

/** The list of pilgrims as a file; the API may refuse it (the 'list.export' right). */
async function exportManifest(pkg: UmrahPackageDetail, files: ReadonlyMap<string, DocumentCheck[]>, followed: readonly FollowUpStep[]) {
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

function PackageContent({ pkg }: { pkg: UmrahPackageDetail }) {
  const t = useTranslations("umrah.package");
  const umrah = useTranslations("umrah");
  const common = useTranslations("common");
  const cityOf = useStayCity();
  const flight = useFlightText();
  const [editing, setEditing] = useState(false);
  const [editingOffer, setEditingOffer] = useState(false);
  const [editingTerms, setEditingTerms] = useState(false);
  const [booking, setBooking] = useState(false);
  const [paying, setPaying] = useState<UmrahBooking | null>(null);
  const [dating, setDating] = useState<UmrahBooking | null>(null);
  const [withdrawing, setWithdrawing] = useState<UmrahBooking | null>(null);
  const [printing, setPrinting] = useState<PrintJob | null>(null);
  const [tab, setTab] = useState("bookings");
  const [shownFiles, setShownFiles] = useState<FilesFilter | null>(null);
  const lists = useRef<HTMLElement>(null);
  const settings = useAgencySettings().data;
  const asked = settings?.pilgrimDocuments;
  const followed = settings?.followUpSteps ?? [];
  const files = useMemo(() => packageFiles(pkg, asked), [pkg, asked]);

  const money = packageFinance(pkg);
  const can = useCan();
  const seeProfit = can("profit.view");
  const manage = can("umrah.manage");
  const empty = pkg.pilgrims.length === 0;
  // A full programme still takes infants: the booking window says so.
  const blocked = pkg.status !== "open" ? umrah("blocked.closed") : null;

  const printPilgrimContract = (pilgrim: Pilgrim) => {
    const ofPilgrim = pkg.bookings.find((b) => b.id === pilgrim.bookingId);
    if (ofPilgrim) setPrinting({ kind: "contract", booking: ofPilgrim, pilgrim });
  };

  return (
    <>
      <section className="mb-6 rounded-2xl border border-gray-100 bg-card p-6 shadow-sm">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-bold text-gray-800">{pkg.name}</h1>
              <PackageStatusBadge status={pkg.status} />
            </div>
            <p className="text-sm text-muted-foreground">
              {[
                umrah("season.name", { season: String(pkg.season) }),
                pkg.departure && t("departure", { value: isolatedDay(pkg.departure) }),
                pkg.returnDate && t("return", { value: isolatedDay(pkg.returnDate) }),
                pkg.airline && isolated(pkg.airline),
                pkg.flight && flight.numbers(pkg.flight),
                ...pkg.stays.map((stay) => stay.hotel && t("stay", { city: cityOf(stay), value: isolated(stay.hotel) })),
                pkg.guideName && t("guide", { value: pkg.guideName }),
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <PriceList pkg={pkg} />
            <div className="max-w-56">
              <Occupancy pkg={pkg} />
            </div>
            <FilesSummary
              files={files}
              onShow={(filter) => {
                setShownFiles(filter);
                setTab("manifest");
                lists.current?.scrollIntoView({ behavior: "smooth" });
              }}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setBooking(true)} disabled={blocked !== null} title={blocked ?? undefined}>
              <UserPlus aria-hidden /> {t("book")}
            </Button>
            {manage && (
              <Button variant="outline" onClick={() => setEditing(true)}>
                <Edit2 aria-hidden /> {common("edit")}
              </Button>
            )}
            <Button variant="outline" disabled={empty} onClick={() => setPrinting({ kind: "manifest" })}>
              <Printer aria-hidden /> {t("print")}
            </Button>
            {can("list.export") && (
              <Button variant="outline" disabled={empty} onClick={() => void exportManifest(pkg, files, followed)}>
                <Download aria-hidden /> {t("export")}
              </Button>
            )}
            <Button variant="outline" disabled={empty} onClick={() => void copyPhones(pkg)}>
              <MessageCircle aria-hidden /> {t("copyPhones")}
            </Button>
          </div>
        </div>
        <div className="@container mt-6 border-t pt-4">
          <dl className={cn("grid grid-cols-2 gap-4", seeProfit ? "@lg:grid-cols-3 @3xl:grid-cols-5" : "@lg:grid-cols-3")}>
            <Figure label={t("revenue")} value={money.revenue} />
            <Figure label={t("collected")} value={money.collected} className="text-green-700" />
            <Figure label={t("outstanding")} value={money.outstanding}>
              <LateNote amount={money.late} />
            </Figure>
            {seeProfit && (
              <>
                <Figure label={t("cost")} value={money.cost} />
                <ExpectedProfit money={money} onEnterCosts={manage ? () => setEditing(true) : undefined} />
              </>
            )}
          </dl>
        </div>
      </section>

      <section ref={lists} className="scroll-mt-4 overflow-clip rounded-2xl border border-gray-100 bg-card shadow-sm">
        <Tabs value={tab} onValueChange={setTab}>
          <div className="border-b bg-muted/50 p-4">
            {/* Without room for all of them, the tabs take two lines instead of leaving the screen. */}
            <TabsList className="flex-wrap justify-start group-data-horizontal/tabs:h-auto">
              <TabsTrigger value="bookings">{t("tabs.bookings", { count: pkg.bookings.length })}</TabsTrigger>
              <TabsTrigger value="manifest">{t("tabs.manifest", { count: pkg.pilgrims.length })}</TabsTrigger>
              {followed.length > 0 && <TabsTrigger value="followUp">{t("tabs.followUp")}</TabsTrigger>}
              <TabsTrigger value="rooms">{t("tabs.rooms")}</TabsTrigger>
              <TabsTrigger value="offer">{t("tabs.offer")}</TabsTrigger>
              <TabsTrigger value="print">{t("tabs.print")}</TabsTrigger>
            </TabsList>
          </div>
          <TabsContent value="bookings">
            <PackageBookings
              pkg={pkg}
              followContracts={!!asked?.includes("contract")}
              onPay={setPaying}
              onDates={setDating}
              onWithdraw={setWithdrawing}
              onContract={(b) => setPrinting({ kind: "contract", booking: b })}
            />
          </TabsContent>
          <TabsContent value="manifest">
            <Manifest pkg={pkg} files={files} shownFiles={shownFiles} onShowFiles={setShownFiles} onContract={printPilgrimContract} />
          </TabsContent>
          {followed.length > 0 && (
            <TabsContent value="followUp">
              <FollowUp pkg={pkg} followed={followed} />
            </TabsContent>
          )}
          <TabsContent value="rooms">
            <Rooms pkg={pkg} onAddHotels={manage ? () => setEditing(true) : undefined} />
          </TabsContent>
          <TabsContent value="offer">
            <PackageOffer
              pkg={pkg}
              onPrint={(picture) => setPrinting({ kind: "offer", picture })}
              onEditTrip={manage ? () => setEditing(true) : undefined}
              onEditOffer={manage ? () => setEditingOffer(true) : undefined}
              onEditTerms={manage ? () => setEditingTerms(true) : undefined}
            />
          </TabsContent>
          <TabsContent value="print">
            <PrintCentre pkg={pkg} onPrint={setPrinting} onEditTrip={manage ? () => setEditing(true) : undefined} />
          </TabsContent>
        </Tabs>
      </section>

      <PackageFormDialog target={editing ? { kind: "edit", pkg } : null} onClose={() => setEditing(false)} />
      <OfferFormDialog pkg={pkg} open={editingOffer} onClose={() => setEditingOffer(false)} />
      <TermsFormDialog pkg={pkg} open={editingTerms} onClose={() => setEditingTerms(false)} />
      <UmrahBookingDialog packageId={booking ? pkg.id : null} onClose={() => setBooking(false)} />
      <PaymentDialog
        target={
          paying && {
            id: paying.id,
            reference: paying.reference,
            customerName: paying.customer.name,
            phone: paying.customer.phone,
            shown: paying,
            asked: askedNow(paying),
            method: paying.paymentMethod,
            endpoint: `/umrah/bookings/${paying.id}/payments`,
          }
        }
        invalidate={UMRAH_KEYS}
        onClose={() => setPaying(null)}
      />
      <InstalmentsDialog booking={dating} departure={pkg.departure} onClose={() => setDating(null)} />
      <WithdrawDialog booking={withdrawing} pilgrims={pkg.pilgrims} onClose={() => setWithdrawing(null)} />
      {printing && <UmrahPrint job={printing} pkg={pkg} onDone={() => setPrinting(null)} />}
    </>
  );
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

/** "Complete files: 32, incomplete: 8". One click lists the incomplete ones. */
function FilesSummary({ files, onShow }: { files: ReadonlyMap<string, DocumentCheck[]>; onShow: (filter: FilesFilter) => void }) {
  const t = useTranslations("umrah.documents");
  if (files.size === 0) return null;
  const incomplete = [...files.values()].filter((checks) => !isComplete(checks)).length;
  if (incomplete === 0) return <p className="text-xs font-bold text-green-700">{t("allComplete")}</p>;
  return (
    <button
      type="button"
      onClick={() => onShow("incomplete")}
      className="cursor-pointer rounded-sm py-1 text-start text-xs text-orange-700 underline decoration-dotted underline-offset-4 hover:decoration-solid"
    >
      {t("summary", { complete: files.size - incomplete, incomplete })}
    </button>
  );
}

/** `children`: a line under the amount. */
function Figure({ label, value, className, children }: { label: string; value: number | string; className?: string; children?: ReactNode }) {
  const money = useMoney();
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={cn("text-lg font-bold text-gray-900", className)}>{typeof value === "number" ? money(value) : value}</dd>
      {children && <dd className="text-xs text-muted-foreground">{children}</dd>}
    </div>
  );
}

const PROFIT_TONE = { gain: "text-green-700", loss: "text-red-700", unsure: undefined } as const;

/** Never a profit that only comes from missing costs. */
function ExpectedProfit({ money, onEnterCosts }: { money: ReturnType<typeof packageFinance>; onEnterCosts?: () => void }) {
  const t = useTranslations("umrah.package");
  const amount = useMoney();
  const trust = profitTrust({ costs: money.cost, withoutCost: money.withoutCost });
  if (trust === "unknown") {
    return (
      <div>
        <dt className="text-xs text-muted-foreground">{t("profit")}</dt>
        <dd className="text-sm font-bold text-orange-700">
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
  return (
    <Figure
      label={t("profit")}
      value={trust === "exact" ? money.profit : t("atMost", { amount: amount(money.profit) })}
      className={PROFIT_TONE[profitTone(trust, money.profit)]}
    >
      {money.withoutCost > 0 && <span className="text-orange-700">{t("withoutCost", { count: money.withoutCost })}</span>}
    </Figure>
  );
}

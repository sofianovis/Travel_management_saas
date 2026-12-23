"use client";

import type { ReactNode } from "react";
import { Building2, Check, Edit2, ImageDown, Printer, X } from "lucide-react";
import { useTranslations } from "use-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { AgreedTerms, UmrahPackageDetail, UmrahStay } from "@/lib/api/types";
import { packageDays } from "@/lib/forms/umrah-offer";
import { isolated } from "@/lib/format";
import { usePriceList } from "@/lib/i18n/use-price-list";
import { useStayCity } from "@/lib/i18n/use-stay-city";
import { useTermsText } from "@/lib/i18n/use-terms-text";
import { dateOfDay, stayEnd } from "@/lib/umrah/offer";
import { balanceDate } from "@/lib/umrah/terms";

/**
 * What the customer is offered: hotels, programme by day, services, payment
 * and cancellation terms. Everyone can print it or send it as a picture; the
 * edit buttons are left out without the 'umrah.manage' right.
 */
export function PackageOffer({
  pkg,
  onPrint,
  onEditHotels,
  onEditOffer,
  onEditTerms,
}: {
  pkg: UmrahPackageDetail;
  onPrint: (picture: boolean) => void;
  onEditHotels?: () => void;
  onEditOffer?: () => void;
  onEditTerms?: () => void;
}) {
  const t = useTranslations("umrah.offer");
  const terms = useTranslations("umrahTerms");
  const { rooms, others } = usePriceList()(pkg);
  const noPrice = rooms.length + others.length === 0;
  return (
    <div className="space-y-8 p-6">
      <div>
        <div className="flex flex-wrap gap-2">
          <Button disabled={noPrice} onClick={() => onPrint(false)}>
            <Printer aria-hidden /> {t("print")}
          </Button>
          <Button variant="outline" disabled={noPrice} onClick={() => onPrint(true)}>
            <ImageDown aria-hidden /> {t("picture")}
          </Button>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">{t(noPrice ? "printNoPrice" : "printHelp")}</p>
      </div>
      <Block title={t("hotels")} action={onEditHotels && <EditButton onClick={onEditHotels}>{t("editHotels")}</EditButton>}>
        {pkg.stays.length === 0 ? (
          <Empty>{t("noHotels")}</Empty>
        ) : (
          <ol className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {pkg.stays.map((stay) => (
              <StayCard key={stay.id} stay={stay} />
            ))}
          </ol>
        )}
      </Block>
      <Block title={t("days")} action={onEditOffer && <EditButton onClick={onEditOffer}>{t("edit")}</EditButton>}>
        {pkg.days.length === 0 ? <Empty>{t("noDays")}</Empty> : <DayList pkg={pkg} />}
      </Block>
      <div className="grid gap-8 md:grid-cols-2">
        <Block title={t("included")}>
          <Services items={pkg.included} icon={<Check aria-hidden className="mt-0.5 size-4 shrink-0 text-green-600" />} />
        </Block>
        <Block title={t("excluded")}>
          <Services items={pkg.excluded} icon={<X aria-hidden className="mt-0.5 size-4 shrink-0 text-red-600" />} />
        </Block>
      </div>
      <Block title={terms("title")} action={onEditTerms && <EditButton onClick={onEditTerms}>{terms("edit")}</EditButton>}>
        {pkg.terms ? <Terms terms={pkg.terms} departure={pkg.departure} /> : <Empty>{terms("empty")}</Empty>}
      </Block>
    </div>
  );
}

function Block({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={title}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold text-gray-800">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

const EditButton = ({ onClick, children }: { onClick: () => void; children: ReactNode }) => (
  <Button variant="outline" size="sm" onClick={onClick}>
    <Edit2 aria-hidden /> {children}
  </Button>
);

const Empty = ({ children }: { children: ReactNode }) => <p className="text-sm text-muted-foreground">{children}</p>;

function Terms({ terms, departure }: { terms: AgreedTerms; departure: string | null }) {
  const t = useTranslations("umrahTerms");
  const text = useTermsText();
  const { deposit, balanceDays, steps, base, claim } = terms;
  const due = balanceDate(balanceDays, departure);
  return (
    <dl className="grid gap-4 text-sm md:grid-cols-2">
      <div>
        <dt className="text-xs text-muted-foreground">{t("deposit")}</dt>
        <dd className="mt-1 font-bold text-gray-900">{deposit ? text.share(deposit) : t("none")}</dd>
      </div>
      <div>
        <dt className="text-xs text-muted-foreground">{t("balance")}</dt>
        <dd className="mt-1 font-bold text-gray-900">
          {balanceDays === null ? t("none") : t("balanceDays", { days: balanceDays })}
          {due && <span className="font-normal text-muted-foreground"> · {isolated(due)}</span>}
        </dd>
      </div>
      <div className="md:col-span-2">
        <dt className="text-xs text-muted-foreground">{t("steps")}</dt>
        {steps.length === 0 ? (
          <dd className="mt-1 font-bold text-gray-900">{t("none")}</dd>
        ) : (
          <dd className="mt-1">
            <ul className="divide-y rounded-xl border bg-muted/30">
              {steps.map((step) => (
                <li key={step.days ?? "booking"} className="flex flex-col gap-0.5 px-4 py-2 sm:flex-row sm:gap-4">
                  <span className="text-gray-600 sm:w-64 sm:shrink-0">{text.when(step)}</span>
                  <span className="font-bold text-gray-900">{text.keeps(step, base)}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-muted-foreground">{t(`claim.${claim}`)}</p>
          </dd>
        )}
      </div>
    </dl>
  );
}

function StayCard({ stay }: { stay: UmrahStay }) {
  const t = useTranslations("umrah");
  const labels = useTranslations("labels");
  const cityOf = useStayCity();
  const { arrival, nights, distance, meals } = stay;
  const end = stayEnd({ arrival: arrival ?? "", nights });
  const facts = [
    arrival && (end ? t("offer.dates", { from: isolated(arrival), to: isolated(end) }) : t("offer.arrival", { date: isolated(arrival) })),
    nights && t("nights", { count: nights }),
    distance !== null && t("offer.distance", { metres: distance }),
    meals && labels(`stayMeals.${meals}`),
  ].filter((fact) => typeof fact === "string" && fact !== "");
  return (
    <li className="rounded-xl border bg-muted/30 p-4">
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Building2 aria-hidden className="size-3.5 text-amber-500" /> {cityOf(stay)}
      </p>
      <p className="mt-1 font-bold text-gray-900">{stay.hotel ? <bdi>{stay.hotel}</bdi> : "—"}</p>
      {facts.map((fact) => (
        <p key={String(fact)} className="mt-1 text-sm text-gray-600">
          {fact}
        </p>
      ))}
    </li>
  );
}

function DayList({ pkg }: { pkg: UmrahPackageDetail }) {
  const t = useTranslations("umrah.offer");
  const length = packageDays(pkg);
  return (
    <ol className="space-y-3">
      {pkg.days.map(({ day, details }) => {
        const date = dateOfDay(pkg.departure, day);
        return (
          <li key={day} className="flex flex-col gap-1 border-s-2 border-primary/30 ps-4 md:flex-row md:gap-4">
            <div className="shrink-0 md:w-36">
              <p className="text-sm font-bold text-gray-800">{t("day", { day })}</p>
              {date && (
                <p className="text-xs text-muted-foreground">
                  <bdi dir="ltr">{date}</bdi>
                </p>
              )}
              {/* The trip was shortened after this was written. */}
              {length !== null && day > length && (
                <Badge variant="outline" className="mt-1 border-amber-200 bg-amber-50 text-amber-800">
                  {t("afterReturn")}
                </Badge>
              )}
            </div>
            <p className="text-sm whitespace-pre-line text-gray-700" dir="auto">
              {details}
            </p>
          </li>
        );
      })}
    </ol>
  );
}

function Services({ items, icon }: { items: string[]; icon: ReactNode }) {
  const t = useTranslations("umrah.offer");
  if (items.length === 0) return <Empty>{t("noList")}</Empty>;
  return (
    <ul className="space-y-1.5 text-sm text-gray-700">
      {items.map((item, index) => (
        <li key={index} className="flex gap-2">
          {icon} <bdi>{item}</bdi>
        </li>
      ))}
    </ul>
  );
}

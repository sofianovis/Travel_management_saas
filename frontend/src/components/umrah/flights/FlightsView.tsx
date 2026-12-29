"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Edit2, PlaneTakeoff, Plus, Trash2, TriangleAlert } from "lucide-react";
import { useTranslations } from "use-intl";
import { useCan } from "@/components/shell/SessionContext";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { errorMessage } from "@/lib/api/client";
import { useUmrahFlights } from "@/lib/api/queries";
import type { UmrahFlight } from "@/lib/api/types";
import { businessToday } from "@/lib/format";
import { useFlightText } from "@/lib/i18n/use-flight-text";
import { replaceQuery } from "@/lib/list-params";
import { seasonParam, useSeason, type SeasonChoice } from "@/lib/umrah/use-season";
import { cn } from "cn";
import { Day } from "@/components/data/Day";
import { NothingYet } from "@/components/data/NothingYet";
import { ReadFailed } from "@/components/data/ReadFailed";
import { PackageStatusBadge, SeatsBar } from "../PackageTable";
import { SeasonFilter } from "../SeasonFilter";
import { FlightDeleteDialog } from "./FlightDeleteDialog";
import { FlightFormDialog, type FlightFormTarget } from "./FlightFormDialog";
import { packageHref } from "../umrah-utils";
import { FlightSummary } from "./FlightSummary";

/** The flights of a season, those still to come first, with their seats and the programmes that share them. */
export function FlightsView() {
  const t = useTranslations("umrahFlights");
  const umrah = useTranslations("umrah.season");
  const can = useCan();
  const { season, current, remember } = useSeason(useSearchParams().get("season"));
  const { data, error } = useUmrahFlights({ season });
  const [form, setForm] = useState<FlightFormTarget | null>(null);
  const [deleting, setDeleting] = useState<UmrahFlight | null>(null);

  const show = (next: SeasonChoice) => replaceQuery({ season: seasonParam(next) });
  const chooseSeason = (next: SeasonChoice) => {
    remember(next);
    show(next);
  };

  const today = businessToday();
  const next = data?.filter((flight) => flight.returnDate >= today) ?? [];
  const past = data?.filter((flight) => flight.returnDate < today).reverse() ?? [];
  const actions = {
    onEdit: can("umrah.manage") ? (flight: UmrahFlight) => setForm({ kind: "edit", flight }) : undefined,
    onDelete: can("record.delete") ? setDeleting : undefined,
  };

  return (
    <div>
      <Button variant="ghost" size="sm" asChild className="mb-4">
        <Link href={`/hajj-umrah?season=${seasonParam(season)}`}>
          <ArrowLeft aria-hidden className="rtl:rotate-180" /> {t("all")}
        </Link>
      </Button>
      <div className="mb-6 flex flex-col items-start justify-between gap-4 md:flex-row md:items-center">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-800">
            <PlaneTakeoff className="text-gray-500 rtl:-scale-x-100" aria-hidden /> {t("title")}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{t("subtitle")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <SeasonFilter season={season} current={current} onChange={chooseSeason} />
          {can("umrah.manage") && (
            <Button onClick={() => setForm({ kind: "create" })}>
              <Plus aria-hidden /> {t("new")}
            </Button>
          )}
        </div>
      </div>

      {data ? (
        data.length === 0 ? (
          <div className="rounded-2xl border bg-card py-16 text-center text-muted-foreground">
            <NothingYet text={season === "" ? t("empty") : t("emptySeason", { season: String(season) })}>
              {can("umrah.manage") && (
                <Button onClick={() => setForm({ kind: "create" })}>
                  <Plus aria-hidden /> {t("new")}
                </Button>
              )}
              {season !== "" && (
                <Button variant="link" onClick={() => show("")}>
                  {umrah("all")}
                </Button>
              )}
            </NothingYet>
          </div>
        ) : (
          <div className="space-y-8">
            <FlightList title={t("next")} flights={next} {...actions} />
            <FlightList title={t("past")} flights={past} past {...actions} />
          </div>
        )
      ) : error ? (
        <ReadFailed error={error} className="rounded-2xl border bg-card py-16">
          {errorMessage(error, t("loadFailed"))}
        </ReadFailed>
      ) : (
        <Skeleton className="h-60 w-full" />
      )}

      <FlightFormDialog
        target={form}
        onClose={() => setForm(null)}
        // A flight saved in another season would vanish from the list: the list follows it.
        onSaved={(flight) => season !== "" && flight.season !== season && show(flight.season)}
      />
      <FlightDeleteDialog flight={deleting} onClose={() => setDeleting(null)} />
    </div>
  );
}

type FlightActions = {
  /** Left out without the 'umrah.manage' right. */
  onEdit?: (flight: UmrahFlight) => void;
  /** Left out without the 'record.delete' right. */
  onDelete?: (flight: UmrahFlight) => void;
};

function FlightList({ title, flights, past = false, ...actions }: { title: string; flights: UmrahFlight[]; past?: boolean } & FlightActions) {
  if (flights.length === 0) return null;
  return (
    <section aria-label={title}>
      <h2 className="mb-3 font-bold text-gray-800">{title}</h2>
      <ul className="grid gap-4 xl:grid-cols-2">
        {flights.map((flight) => (
          <FlightCard key={flight.id} flight={flight} past={past} {...actions} />
        ))}
      </ul>
    </section>
  );
}

function FlightCard({ flight, past, onEdit, onDelete }: { flight: UmrahFlight; past: boolean } & FlightActions) {
  const t = useTranslations("umrahFlights");
  const common = useTranslations("common");
  const { route, name } = useFlightText();
  const inUse = flight.programmes.length > 0;
  return (
    <li className={cn("rounded-2xl border border-gray-100 bg-card p-5 shadow-sm", past && "bg-muted/30")}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <h3 className="font-bold text-gray-900">
          <Day date={flight.departure} /> · {route(flight.outbound)}
        </h3>
        <div className="flex shrink-0 gap-1">
          {onEdit && (
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => onEdit(flight)}
              aria-label={t("editLabel", { name: name(flight) })}
              title={common("edit")}
            >
              <Edit2 aria-hidden />
            </Button>
          )}
          {onDelete && (
            <Button
              variant="ghost"
              size="icon-sm"
              disabled={inUse}
              onClick={() => onDelete(flight)}
              aria-label={t("deleteLabel", { name: name(flight) })}
              title={inUse ? t("inUse") : common("delete")}
              className="hover:bg-red-50 hover:text-red-600"
            >
              <Trash2 aria-hidden />
            </Button>
          )}
        </div>
      </div>
      <FlightSummary flight={flight} />
      <div className="mt-4 border-t pt-4">
        {flight.seats === null ? (
          <p className="text-xs font-bold text-gray-700">{t("taken", { count: flight.taken })}</p>
        ) : (
          <div className="max-w-56">
            <SeatsBar taken={flight.taken} seats={flight.seats} />
          </div>
        )}
        {flight.notes && (
          <p className="mt-3 text-sm whitespace-pre-line text-gray-600" dir="auto">
            {flight.notes}
          </p>
        )}
        <h4 className="mt-4 mb-2 text-xs text-muted-foreground">{t("programmes")}</h4>
        {inUse ? (
          <ul className="space-y-2">
            {flight.programmes.map((pkg) => (
              <li key={pkg.id} className="text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={packageHref(pkg.id)} className="font-bold text-gray-900 hover:underline">
                    <bdi>{pkg.name}</bdi>
                  </Link>
                  <PackageStatusBadge status={pkg.status} />
                  <span className="text-xs text-gray-600">{t("taken", { count: pkg.booked })}</span>
                </div>
                {pkg.problem && (
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-amber-800">
                    <TriangleAlert aria-hidden className="size-3.5 shrink-0" /> {pkg.problem}
                  </p>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">{t("noProgramme")}</p>
        )}
      </div>
    </li>
  );
}

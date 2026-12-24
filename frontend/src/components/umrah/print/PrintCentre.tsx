"use client";

import { useState } from "react";
import { Printer, Search } from "lucide-react";
import { useTranslations } from "use-intl";
import { useLetterhead } from "@/components/data/AgencyPrint";
import { ChoiceButtons } from "@/components/data/ChoiceButtons";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import type { Pilgrim, UmrahPackageDetail } from "@/lib/api/types";
import { isolated } from "@/lib/format";
import {
  BADGE_HOTELS,
  BADGE_SIZES,
  badgeHotels,
  PHOTO_CHOICES,
  badgesPerPage,
  guidePhones,
  showsPhoto,
  type BadgeSize,
  type PhotoChoice,
} from "@/lib/umrah/badges";
import { Badge, type BadgeOptions } from "./BadgeSheet";
import { usePhotos } from "./use-photos";

const SIZES = Object.keys(BADGE_SIZES) as BadgeSize[];

/**
 * What can be printed for one pilgrim, some of them or the whole group
 * (phase 2, piece 8). Badges first; labels and lists come next.
 */
export function PrintCentre({
  pkg,
  onPrint,
  onEditTrip,
}: {
  pkg: UmrahPackageDetail;
  onPrint: (people: readonly Pilgrim[], options: BadgeOptions) => void;
  /** Left out for those who may not change the programme. */
  onEditTrip?: () => void;
}) {
  const t = useTranslations("umrah.printing");
  const manifest = useTranslations("umrah.manifest");
  const [size, setSize] = useState<BadgeSize>("large");
  const [photos, setPhotos] = useState<PhotoChoice>("everyone");
  /** Null: the whole group, those booked meanwhile included. */
  const [ticked, setTicked] = useState<ReadonlySet<string> | null>(null);

  if (pkg.pilgrims.length === 0) return <p className="py-16 text-center text-sm text-muted-foreground">{manifest("empty")}</p>;

  const people = ticked ? pkg.pilgrims.filter((p) => ticked.has(p.id)) : pkg.pilgrims;
  const count = people.length;
  const options = { size, photos };

  return (
    <div className="grid grid-cols-1 gap-8 p-4 md:p-6 lg:grid-cols-[minmax(0,1fr)_auto]">
      <div className="min-w-0 space-y-6">
        <div>
          <h2 className="text-lg font-bold">{t("badges")}</h2>
          <p className="text-sm text-muted-foreground">{t("badgesHelp")}</p>
        </div>
        <Choice label={t("size")}>
          <ChoiceButtons label={t("size")} options={SIZES.map((value) => ({ value, label: t(`sizes.${value}`) }))} value={size} onChange={setSize} />
        </Choice>
        <Choice label={t("photos")}>
          <ChoiceButtons
            label={t("photos")}
            options={PHOTO_CHOICES.map((value) => ({ value, label: t(`photoChoices.${value}`) }))}
            value={photos}
            onChange={setPhotos}
          />
        </Choice>
        <Choice label={t("who")}>
          <ChoiceButtons
            label={t("who")}
            options={[
              { value: "all", label: t("wholeGroup", { count: pkg.pilgrims.length }) },
              { value: "some", label: t("some") },
            ]}
            value={ticked ? "some" : "all"}
            onChange={(value) => setTicked(value === "all" ? null : (ticked ?? new Set()))}
          />
          {ticked && <PeopleList pkg={pkg} ticked={ticked} onChange={setTicked} />}
        </Choice>
        <Missing pkg={pkg} people={people} photos={photos} onEditTrip={onEditTrip} />
        <div className="space-y-2">
          <Button size="lg" disabled={count === 0} onClick={() => onPrint(people, options)} className="max-md:w-full">
            <Printer aria-hidden /> {t("print", { count })}
          </Button>
          <p className="text-xs text-muted-foreground">
            {count > 0 && t("pages", { count: Math.ceil(count / badgesPerPage(size)) })} {t("realSize")}
          </p>
        </div>
      </div>
      <Preview pkg={pkg} pilgrim={people[0] ?? pkg.pilgrims[0]} options={options} />
    </div>
  );
}

function Choice({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      {/* The buttons carry this name themselves. */}
      <p aria-hidden className="text-sm font-bold">
        {label}
      </p>
      {children}
    </div>
  );
}

/** Everyone on the programme, found by name, passport or booking. */
function PeopleList({
  pkg,
  ticked,
  onChange,
}: {
  pkg: UmrahPackageDetail;
  ticked: ReadonlySet<string>;
  onChange: (ids: ReadonlySet<string>) => void;
}) {
  const t = useTranslations("umrah.printing");
  const manifest = useTranslations("umrah.manifest");
  const [query, setQuery] = useState("");
  const references = new Map(pkg.bookings.map((booking) => [booking.id, booking.reference]));
  const term = query.trim().toLowerCase();
  const shown = pkg.pilgrims.filter((p) =>
    [p.name, p.nameLatin, p.passport, references.get(p.bookingId)].some((value) => value?.toLowerCase().includes(term)),
  );
  const count = shown.filter((p) => ticked.has(p.id)).length;
  const all = shown.length > 0 && count === shown.length;
  const tick = (people: readonly Pilgrim[], on: boolean) => {
    const next = new Set(ticked);
    for (const { id } of people)
      if (on) next.add(id);
      else next.delete(id);
    onChange(next);
  };

  return (
    <div className="max-w-xl rounded-xl border">
      <div className="flex flex-col gap-3 border-b p-3 sm:flex-row sm:items-center">
        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium whitespace-nowrap sm:min-h-0">
          <Checkbox
            checked={all ? true : count > 0 ? "indeterminate" : false}
            disabled={shown.length === 0}
            onCheckedChange={() => tick(shown, !all)}
          />
          {t("tickShown", { count: shown.length })}
        </label>
        <div className="relative flex-1">
          <Search aria-hidden className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("searchHint")}
            aria-label={manifest("search")}
            className="ps-9"
          />
        </div>
      </div>
      <ul className="max-h-80 divide-y overflow-y-auto">
        {shown.map((p) => (
          <li key={p.id}>
            <label className="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-1.5 text-sm hover:bg-muted/50">
              <Checkbox checked={ticked.has(p.id)} onCheckedChange={() => tick([p], !ticked.has(p.id))} />
              <span className="min-w-0 flex-1 font-medium">{p.name}</span>
              <bdi className="text-xs text-muted-foreground">{references.get(p.bookingId)}</bdi>
            </label>
          </li>
        ))}
        {shown.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted-foreground">{t("nobodyFound")}</li>}
      </ul>
    </div>
  );
}

/** What the badges will be printed without. Nothing holds the print back. */
function Missing({
  pkg,
  people,
  photos,
  onEditTrip,
}: {
  pkg: UmrahPackageDetail;
  people: readonly Pilgrim[];
  photos: PhotoChoice;
  onEditTrip?: () => void;
}) {
  const t = useTranslations("umrah.printing.missing");
  const common = useTranslations("common");
  const names = (list: readonly Pilgrim[]) => list.map((p) => isolated(p.name)).join(common("comma"));
  const faceless = people.filter((p) => showsPhoto(p, photos) && !p.photoFileId);
  const arabicOnly = people.filter((p) => !p.nameLatin);
  const noPhone = guidePhones(pkg).length === 0;
  const hotels = badgeHotels(pkg.stays).length;
  const noHotel = hotels === 0;
  if (!noPhone && !noHotel && hotels <= BADGE_HOTELS && faceless.length + arabicOnly.length === 0) return null;
  return (
    <div className="max-w-xl space-y-3 rounded-xl border border-orange-200 bg-orange-50 p-4 text-sm text-orange-800">
      {noPhone && <p className="font-bold">{t("guidePhone")}</p>}
      {noHotel && <p className="font-bold">{t("hotels")}</p>}
      {hotels > BADGE_HOTELS && <p className="font-bold">{t("moreHotels", { count: BADGE_HOTELS })}</p>}
      {(noPhone || noHotel) && onEditTrip && (
        <Button variant="outline" size="sm" onClick={onEditTrip} className="max-md:h-11">
          {t("fill")}
        </Button>
      )}
      {faceless.length > 0 && (
        <details>
          <summary className="cursor-pointer">{t("photo", { count: faceless.length })}</summary>
          <p className="pt-1 text-xs">{names(faceless)}</p>
        </details>
      )}
      {arabicOnly.length > 0 && (
        <details>
          <summary className="cursor-pointer">{t("latin", { count: arabicOnly.length })}</summary>
          <p className="pt-1 text-xs">{names(arabicOnly)}</p>
        </details>
      )}
    </div>
  );
}

/** The first badge as it will come out, in the language of the page. */
function Preview({ pkg, pilgrim, options }: { pkg: UmrahPackageDetail; pilgrim: Pilgrim; options: BadgeOptions }) {
  const t = useTranslations("umrah.printing");
  const { settings, logo } = useLetterhead();
  const { photos } = usePhotos(showsPhoto(pilgrim, options.photos) ? [pilgrim] : []);
  return (
    <figure className="space-y-2 justify-self-center lg:w-80">
      <figcaption className="text-sm font-bold">{t("preview")}</figcaption>
      <div className="w-fit shadow-md" style={{ zoom: options.size === "large" ? 0.78 : 0.95 }}>
        <Badge pilgrim={pilgrim} pkg={pkg} settings={settings} logo={logo} pictures={photos} {...options} />
      </div>
    </figure>
  );
}

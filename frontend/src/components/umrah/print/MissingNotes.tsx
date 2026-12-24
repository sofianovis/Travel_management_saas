import { useTranslations } from "use-intl";
import { Button } from "@/components/ui/button";
import type { AgencySettings, Pilgrim, UmrahPackageDetail } from "@/lib/api/types";
import { isolated } from "@/lib/format";
import { BADGE_HOTELS, badgeHotels, guidePhones, showsPhoto, type PhotoChoice } from "@/lib/umrah/badges";
import { LABEL_HOTELS, type LabelKind } from "@/lib/umrah/labels";

/** What the badges or labels will be printed without. Nothing holds the print back. */
export function MissingNotes({
  what,
  pkg,
  settings,
  people,
  photos,
  onEditTrip,
}: {
  what: "badges" | LabelKind;
  pkg: UmrahPackageDetail;
  settings?: AgencySettings;
  people: readonly Pilgrim[];
  /** On badges only. */
  photos: PhotoChoice;
  onEditTrip?: () => void;
}) {
  const t = useTranslations("umrah.printing.missing");
  const common = useTranslations("common");
  const names = (list: readonly Pilgrim[]) => list.map((p) => isolated(p.name)).join(common("comma"));

  // A Zamzam label says nothing of the guide and the hotels.
  const trip = what !== "zamzam";
  const [hotels, room] =
    what === "badges" ? [badgeHotels(pkg.stays).length, BADGE_HOTELS] : [pkg.stays.filter((stay) => stay.hotel).length, LABEL_HOTELS];
  const noGuidePhone = trip && guidePhones(pkg).length === 0;
  const noHotel = trip && hotels === 0;
  const notes = [
    settings && !settings.phone && t("agencyPhone"),
    noGuidePhone && t(what === "badges" ? "guidePhone" : "guidePhoneLabels"),
    noHotel && t("hotels"),
    trip && hotels > room && t("moreHotels", { count: room }),
  ].filter((note) => typeof note === "string");

  const faceless = what === "badges" ? people.filter((p) => showsPhoto(p, photos) && !p.photoFileId) : [];
  const arabicOnly = people.filter((p) => !p.nameLatin);
  const lists = [
    { key: "photo", people: faceless },
    { key: "latin", people: arabicOnly },
  ] as const;
  if (notes.length + faceless.length + arabicOnly.length === 0) return null;

  return (
    <div className="max-w-xl space-y-3 rounded-xl border border-orange-200 bg-orange-50 p-4 text-sm text-orange-800">
      {notes.map((note) => (
        <p key={note} className="font-bold">
          {note}
        </p>
      ))}
      {(noGuidePhone || noHotel) && onEditTrip && (
        <Button variant="outline" size="sm" onClick={onEditTrip} className="max-md:h-11">
          {t("fill")}
        </Button>
      )}
      {lists.map(
        (list) =>
          list.people.length > 0 && (
            <details key={list.key}>
              <summary className="cursor-pointer">{t(list.key, { count: list.people.length })}</summary>
              <p className="pt-1 text-xs">{names(list.people)}</p>
            </details>
          ),
      )}
    </div>
  );
}

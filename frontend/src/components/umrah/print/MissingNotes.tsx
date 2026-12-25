import { useTranslations } from "use-intl";
import type { AgencySettings, Pilgrim, UmrahPackageDetail } from "@/lib/api/types";
import { BADGE_HOTELS, badgeHotels, guidePhones, showsPhoto, type PhotoChoice } from "@/lib/umrah/badges";
import { LABEL_HOTELS, type LabelKind } from "@/lib/umrah/labels";
import { NotesBox } from "./NotesBox";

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
  return (
    <NotesBox
      notes={notes}
      lists={[
        { key: "photo", text: t("photo", { count: faceless.length }), people: faceless },
        { key: "latin", text: t("latin", { count: arabicOnly.length }), people: arabicOnly },
      ]}
      onFill={noGuidePhone || noHotel ? onEditTrip : undefined}
    />
  );
}

import { Printer } from "lucide-react";
import { useTranslations } from "use-intl";
import { ChoiceButtons } from "@/components/data/ChoiceButtons";
import { Button } from "@/components/ui/button";
import type { AgencySettings, UmrahPackageDetail } from "@/lib/api/types";
import { useStayCity } from "@/lib/i18n/use-stay-city";
import { busesOf, listState, phoneOf, roomingOf, type ListKind, type ListOptions } from "@/lib/umrah/lists";
import { stayNames } from "@/lib/umrah/rooms";
import { Choice } from "./Choice";
import { ListSheet } from "./lists/ListSheet";
import { NotesBox, type PeopleNote } from "./NotesBox";
import type { SheetProps } from "./parts";

const ALL = "all";

/** The choices of a list, what it will lack, and what it looks like. It is always for the whole group. */
export function ListPanel({
  list,
  options,
  onChange,
  onPrint,
  onEditTrip,
  ...sheet
}: SheetProps & {
  list: ListKind;
  options: ListOptions;
  onChange: (options: ListOptions) => void;
  onPrint: (options: ListOptions) => void;
  /** Left out for those who may not change the programme. */
  onEditTrip?: () => void;
}) {
  const t = useTranslations("umrah.printing");
  const { pkg, settings } = sheet;
  const names = stayNames(pkg.stays, useStayCity());
  // A hotel taken off the programme meanwhile is no longer chosen.
  const stayId = pkg.stays.some((stay) => stay.id === options.stayId) ? options.stayId : null;
  const chosen = { ...options, stayId };
  const state = listState(list, pkg, settings);

  return (
    <>
      <div className="min-w-0 space-y-6">
        {list === "hotels" && pkg.stays.length > 1 && (
          <Choice label={t("hotel")}>
            <ChoiceButtons
              label={t("hotel")}
              options={[{ value: ALL, label: t("allHotels") }, ...pkg.stays.map(({ id }) => ({ value: id, label: names.get(id) ?? "" }))]}
              value={stayId ?? ALL}
              onChange={(value) => onChange({ ...options, stayId: value === ALL ? null : value })}
            />
          </Choice>
        )}
        {list === "hotels" && <PassportChoice options={options} onChange={onChange} />}
        <ListNotes list={list} pkg={pkg} settings={settings} stayId={stayId} onEditTrip={onEditTrip} />
        {state === "nothing" && list === "incomplete" ? (
          <p className="text-sm font-bold text-green-700">{t("lists.nothingMissing")}</p>
        ) : (
          <Button size="lg" disabled={state !== "ready"} onClick={() => onPrint(chosen)} className="max-md:w-full">
            <Printer aria-hidden /> {t("printList")}
          </Button>
        )}
      </div>
      {state === "ready" && (
        <figure className="space-y-2 justify-self-center lg:w-80">
          <figcaption className="text-sm font-bold">{t("preview")}</figcaption>
          {/* The top of the first page, too small to be read line by line: the same people are on the other tabs. */}
          <div aria-hidden inert className="h-100 w-80 overflow-hidden shadow-md">
            <div className="w-200 bg-white p-15 [&>[data-page]~[data-page]]:hidden" style={{ zoom: 0.4 }}>
              <ListSheet list={list} options={chosen} {...sheet} />
            </div>
          </div>
        </figure>
      )}
    </>
  );
}

/** Whether the hotels' lists carry the passport numbers. */
export function PassportChoice({ options, onChange }: { options: ListOptions; onChange: (options: ListOptions) => void }) {
  const t = useTranslations("umrah.printing");
  return (
    <Choice label={t("passports")}>
      <ChoiceButtons
        label={t("passports")}
        options={(["with", "without"] as const).map((value) => ({ value, label: t(`passportChoices.${value}`) }))}
        value={options.passports ? "with" : "without"}
        onChange={(value) => onChange({ ...options, passports: value === "with" })}
      />
    </Choice>
  );
}

/** What the list will come out without. */
export function ListNotes({
  list,
  pkg,
  settings,
  stayId,
  onEditTrip,
}: {
  list: ListKind;
  pkg: UmrahPackageDetail;
  settings?: AgencySettings;
  stayId: string | null;
  onEditTrip?: () => void;
}) {
  const t = useTranslations("umrah.printing.lists");
  const missing = useTranslations("umrah.printing.missing");
  const names = stayNames(pkg.stays, useStayCity());
  const { pilgrims } = pkg;

  switch (list) {
    case "hotels": {
      if (pkg.stays.length === 0) return <NotesBox notes={[missing("hotels")]} lists={[]} onFill={onEditTrip} />;
      const stays = pkg.stays
        .filter(({ id }) => stayId === null || id === stayId)
        .map((stay) => ({ stay, hotel: names.get(stay.id) ?? "", ...roomingOf(pkg, stay.id) }));
      const unnumbered = stays.flatMap(({ hotel, rooms }) => {
        const count = rooms.filter(({ room }) => !room.number).length;
        return count > 0 ? [t("noNumber", { hotel, count })] : [];
      });
      const waiting = stays.map(({ stay, hotel, waiting }): PeopleNote => ({
        key: stay.id,
        text: t("noRoom", { hotel, count: waiting.length }),
        people: waiting,
      }));
      return <NotesBox notes={unnumbered} lists={waiting} />;
    }
    case "buses": {
      const buses = busesOf(pilgrims);
      const without = buses.find(({ bus }) => bus === null)?.people ?? [];
      const alone = buses.length === 1 && without.length > 0;
      const silent = pilgrims.filter((p) => !phoneOf(p, pkg.bookings));
      return (
        <NotesBox
          notes={alone ? [t("noBuses")] : []}
          lists={[
            { key: "bus", text: t("noBus", { count: without.length }), people: alone ? [] : without },
            { key: "phone", text: t("noPhone", { count: silent.length }), people: silent },
          ]}
        />
      );
    }
    case "airport": {
      const passport = pilgrims.filter((p) => !p.passport);
      const visa = settings?.followUpSteps.includes("visa") ? pilgrims.filter((p) => !p.steps.visa?.number) : [];
      return (
        <NotesBox
          notes={[]}
          lists={[
            { key: "passport", text: t("noPassport", { count: passport.length }), people: passport },
            { key: "visa", text: t("noVisa", { count: visa.length }), people: visa },
          ]}
        />
      );
    }
    case "incomplete":
      return null;
  }
}

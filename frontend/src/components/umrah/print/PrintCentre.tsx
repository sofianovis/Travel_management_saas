"use client";

import { useState } from "react";
import { Printer } from "lucide-react";
import { useTranslations } from "use-intl";
import { useLetterhead } from "@/components/data/AgencyPrint";
import { ChoiceButtons } from "@/components/data/ChoiceButtons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Pilgrim, UmrahPackageDetail } from "@/lib/api/types";
import { BADGE_SIZES, PHOTO_CHOICES, badgesPerPage, showsPhoto, type BadgeSize } from "@/lib/umrah/badges";
import {
  LABEL_COPIES,
  LABEL_DEFAULTS,
  LABEL_KINDS,
  LABEL_SHEETS,
  labelPages,
  labelsPerSheet,
  type LabelOptions,
  type LabelSheetSize,
  type LabelKind,
} from "@/lib/umrah/labels";
import { LIST_DEFAULTS, LIST_KINDS, PACK_DEFAULTS, type ListKind } from "@/lib/umrah/lists";
import { Badge, type BadgeOptions } from "./BadgeSheet";
import { Choice } from "./Choice";
import { Label } from "./LabelSheet";
import { ListPanel } from "./ListPanel";
import { MissingNotes } from "./MissingNotes";
import { PackPanel } from "./PackPanel";
import { PeopleList } from "./PeopleList";
import type { SheetProps } from "./parts";
import type { PrintJob } from "./UmrahPrint";
import { usePhotos } from "./use-photos";

type CardKind = "badges" | LabelKind;
type Kind = CardKind | ListKind | "pack";
/** Two rows of buttons: what is cut or stuck, for each pilgrim, and the lists of the whole group. */
const KINDS: Record<"cards" | "lists", readonly Kind[]> = { cards: ["badges", ...LABEL_KINDS], lists: ["pack", ...LIST_KINDS] };
const isList = (kind: Kind): kind is ListKind => (LIST_KINDS as readonly Kind[]).includes(kind);
const BADGES = Object.keys(BADGE_SIZES) as BadgeSize[];
const SHEETS = Object.keys(LABEL_SHEETS) as LabelSheetSize[];
/** Makes the previews about as wide as a phone's page. */
const ZOOM = { large: 0.78, small: 0.95, four: 0.78, eight: 0.78, twentyFour: 1.15 };

/**
 * What can be printed for a group (phase 2, piece 8): badges, labels for the
 * luggage and for the Zamzam water, for all or some of the pilgrims; and the
 * lists for the hotels, the buses, the airport and the office, one by one or
 * several together (the departure pack).
 */
export function PrintCentre({
  pkg,
  onPrint,
  onEditTrip,
}: {
  pkg: UmrahPackageDetail;
  onPrint: (job: PrintJob) => void;
  /** Left out for those who may not change the programme. */
  onEditTrip?: () => void;
}) {
  const t = useTranslations("umrah.printing");
  const manifest = useTranslations("umrah.manifest");
  const { settings, logo } = useLetterhead();
  const [what, setWhat] = useState<Kind>("badges");
  const [badge, setBadge] = useState<BadgeOptions>({ size: "large", photos: "everyone" });
  const [labels, setLabels] = useState(LABEL_DEFAULTS);
  const [lists, setLists] = useState(LIST_DEFAULTS);
  const [pack, setPack] = useState(PACK_DEFAULTS);
  /** Null: the whole group, those booked meanwhile included. */
  const [ticked, setTicked] = useState<ReadonlySet<string> | null>(null);

  if (pkg.pilgrims.length === 0) return <p className="py-16 text-center text-sm text-muted-foreground">{manifest("empty")}</p>;

  const sheet = { pkg, settings, logo };
  return (
    <div className="grid grid-cols-1 gap-8 p-4 md:p-6 lg:grid-cols-[minmax(0,1fr)_auto]">
      <div className="min-w-0 space-y-4 lg:col-span-2">
        <h2 className="font-bold">{t("what")}</h2>
        {(["cards", "lists"] as const).map((group) => (
          <div key={group} className="space-y-1">
            <p aria-hidden className="text-xs text-muted-foreground">
              {t(`groups.${group}`)}
            </p>
            <ChoiceButtons
              label={t(`groups.${group}`)}
              options={KINDS[group].map((value) => ({ value, label: t(`kinds.${value}`) }))}
              value={what}
              onChange={setWhat}
            />
          </div>
        ))}
        <p className="text-sm text-muted-foreground">{t(`help.${what}`)}</p>
      </div>
      {what === "pack" ? (
        <PackPanel
          ticked={pack}
          onTick={setPack}
          options={lists}
          onChange={setLists}
          onPrint={(chosen) => onPrint({ kind: "pack", lists: chosen, options: { ...lists, stayId: null } })}
          onEditTrip={onEditTrip}
          pkg={pkg}
          settings={settings}
        />
      ) : isList(what) ? (
        <ListPanel
          list={what}
          options={lists}
          onChange={setLists}
          onPrint={(options) => onPrint({ kind: "list", list: what, options })}
          onEditTrip={onEditTrip}
          {...sheet}
        />
      ) : (
        <CardPanel
          what={what}
          badge={badge}
          onBadge={setBadge}
          labels={labels}
          onLabels={setLabels}
          ticked={ticked}
          onTick={setTicked}
          onPrint={onPrint}
          onEditTrip={onEditTrip}
          {...sheet}
        />
      )}
    </div>
  );
}

/** Badges or labels: their size, whose, what they will lack, and the first one as it will come out. */
function CardPanel({
  what,
  badge,
  onBadge,
  labels,
  onLabels,
  ticked,
  onTick,
  onPrint,
  onEditTrip,
  ...sheet
}: SheetProps & {
  what: CardKind;
  badge: BadgeOptions;
  onBadge: (options: BadgeOptions) => void;
  labels: Record<LabelKind, LabelOptions>;
  onLabels: (options: Record<LabelKind, LabelOptions>) => void;
  ticked: ReadonlySet<string> | null;
  onTick: (ids: ReadonlySet<string> | null) => void;
  onPrint: (job: PrintJob) => void;
  onEditTrip?: () => void;
}) {
  const t = useTranslations("umrah.printing");
  const { pkg, settings } = sheet;
  const people = ticked ? pkg.pilgrims.filter((p) => ticked.has(p.id)) : pkg.pilgrims;
  const pilgrim = people[0] ?? pkg.pilgrims[0];
  const count = people.length * (what === "badges" ? 1 : labels[what].copies);
  const pages = what === "badges" ? Math.ceil(count / badgesPerPage(badge.size)) : labelPages(people, labels[what]).length;
  const print = () =>
    onPrint(what === "badges" ? { kind: "badges", people, options: badge } : { kind: "labels", label: what, people, options: labels[what] });

  return (
    <>
      <div className="min-w-0 space-y-6">
        {what === "badges" ? (
          <BadgeChoices value={badge} onChange={onBadge} />
        ) : (
          <LabelChoices value={labels[what]} onChange={(options) => onLabels({ ...labels, [what]: options })} />
        )}
        <Choice label={t("who")}>
          <ChoiceButtons
            label={t("who")}
            options={[
              { value: "all", label: t("wholeGroup", { count: pkg.pilgrims.length }) },
              { value: "some", label: t("some") },
            ]}
            value={ticked ? "some" : "all"}
            onChange={(value) => onTick(value === "all" ? null : (ticked ?? new Set()))}
          />
          {ticked && <PeopleList pkg={pkg} ticked={ticked} onChange={onTick} />}
        </Choice>
        <MissingNotes what={what} pkg={pkg} settings={settings} people={people} photos={badge.photos} onEditTrip={onEditTrip} />
        <div className="space-y-2">
          <Button size="lg" disabled={count === 0} onClick={print} className="max-md:w-full">
            <Printer aria-hidden /> {t(what === "badges" ? "print" : "printLabels", { count })}
          </Button>
          <p className="text-xs text-muted-foreground">
            {count > 0 && t("pages", { count: pages })} {t("realSize")} {what !== "badges" && !labels[what].cutLines && t("tryFirst")}
          </p>
        </div>
      </div>
      <figure className="space-y-2 justify-self-center lg:w-80">
        <figcaption className="text-sm font-bold">{t("preview")}</figcaption>
        <div className="w-fit shadow-md" style={{ zoom: ZOOM[what === "badges" ? badge.size : labels[what].sheet] }}>
          {what === "badges" ? (
            <BadgePreview pilgrim={pilgrim} {...sheet} {...badge} />
          ) : (
            <Label kind={what} pilgrim={pilgrim} {...sheet} {...labels[what]} />
          )}
        </div>
      </figure>
    </>
  );
}

/** The first badge as it will come out, in the language of the page. */
function BadgePreview(props: SheetProps & BadgeOptions & { pilgrim: Pilgrim }) {
  const { photos } = usePhotos(showsPhoto(props.pilgrim, props.photos) ? [props.pilgrim] : []);
  return <Badge {...props} pictures={photos} />;
}

function BadgeChoices({ value, onChange }: { value: BadgeOptions; onChange: (value: BadgeOptions) => void }) {
  const t = useTranslations("umrah.printing");
  return (
    <>
      <Choice label={t("size")}>
        <ChoiceButtons
          label={t("size")}
          options={BADGES.map((size) => ({ value: size, label: t(`sizes.${size}`) }))}
          value={value.size}
          onChange={(size) => onChange({ ...value, size })}
        />
      </Choice>
      <Choice label={t("photos")}>
        <ChoiceButtons
          label={t("photos")}
          options={PHOTO_CHOICES.map((photos) => ({ value: photos, label: t(`photoChoices.${photos}`) }))}
          value={value.photos}
          onChange={(photos) => onChange({ ...value, photos })}
        />
      </Choice>
    </>
  );
}

function LabelChoices({ value, onChange }: { value: LabelOptions; onChange: (value: LabelOptions) => void }) {
  const t = useTranslations("umrah.printing");
  const most = labelsPerSheet(value.sheet) - 1;
  return (
    <>
      <Choice label={t("sheet")}>
        <ChoiceButtons
          label={t("sheet")}
          options={SHEETS.map((sheet) => ({ value: sheet, label: t(`sheets.${sheet}`) }))}
          value={value.sheet}
          onChange={(sheet) => onChange({ ...value, sheet, used: 0 })}
        />
      </Choice>
      <Choice label={t("copies")}>
        <ChoiceButtons
          label={t("copies")}
          options={LABEL_COPIES.map((copies) => ({ value: String(copies), label: String(copies) }))}
          value={String(value.copies)}
          onChange={(copies) => onChange({ ...value, copies: Number(copies) })}
        />
      </Choice>
      <Choice label={t("paper")}>
        <ChoiceButtons
          label={t("paper")}
          options={(["stickers", "plain"] as const).map((paper) => ({ value: paper, label: t(`papers.${paper}`) }))}
          value={value.cutLines ? "plain" : "stickers"}
          onChange={(paper) => onChange({ ...value, cutLines: paper === "plain", used: 0 })}
        />
      </Choice>
      {!value.cutLines && (
        <label className="block space-y-2">
          <span className="block text-sm font-bold">{t("used")}</span>
          <Input
            type="number"
            inputMode="numeric"
            min={0}
            max={most}
            placeholder="0"
            value={value.used || ""}
            onChange={(e) => onChange({ ...value, used: Math.min(most, Math.max(0, Math.trunc(Number(e.target.value)) || 0)) })}
            className="w-24"
          />
          <span className="block text-xs text-muted-foreground">{t("usedHelp")}</span>
        </label>
      )}
    </>
  );
}

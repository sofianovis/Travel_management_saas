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
} from "@/lib/umrah/labels";
import { Badge, type BadgeOptions } from "./BadgeSheet";
import { Label } from "./LabelSheet";
import { MissingNotes } from "./MissingNotes";
import { PeopleList } from "./PeopleList";
import type { SheetProps } from "./parts";
import type { PrintJob } from "./UmrahPrint";
import { usePhotos } from "./use-photos";

const KINDS = ["badges", ...LABEL_KINDS] as const;
const BADGES = Object.keys(BADGE_SIZES) as BadgeSize[];
const SHEETS = Object.keys(LABEL_SHEETS) as LabelSheetSize[];
/** Makes the previews about as wide as a phone's page. */
const ZOOM = { large: 0.78, small: 0.95, four: 0.78, eight: 0.78, twentyFour: 1.15 };

/**
 * What can be printed for one pilgrim, some of them or the whole group
 * (phase 2, piece 8): badges, labels for the luggage and for the Zamzam water.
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
  const [what, setWhat] = useState<(typeof KINDS)[number]>("badges");
  const [badge, setBadge] = useState<BadgeOptions>({ size: "large", photos: "everyone" });
  const [labels, setLabels] = useState(LABEL_DEFAULTS);
  /** Null: the whole group, those booked meanwhile included. */
  const [ticked, setTicked] = useState<ReadonlySet<string> | null>(null);

  if (pkg.pilgrims.length === 0) return <p className="py-16 text-center text-sm text-muted-foreground">{manifest("empty")}</p>;

  const people = ticked ? pkg.pilgrims.filter((p) => ticked.has(p.id)) : pkg.pilgrims;
  const count = people.length * (what === "badges" ? 1 : labels[what].copies);
  const pages = what === "badges" ? Math.ceil(count / badgesPerPage(badge.size)) : labelPages(people, labels[what]).length;
  const print = () =>
    onPrint(what === "badges" ? { kind: "badges", people, options: badge } : { kind: "labels", label: what, people, options: labels[what] });
  const sheet = { pkg, settings, logo, pilgrim: people[0] ?? pkg.pilgrims[0] };

  return (
    <div className="grid grid-cols-1 gap-8 p-4 md:p-6 lg:grid-cols-[minmax(0,1fr)_auto]">
      <div className="min-w-0 space-y-6">
        <div className="space-y-2">
          <ChoiceButtons label={t("what")} options={KINDS.map((value) => ({ value, label: t(`kinds.${value}`) }))} value={what} onChange={setWhat} />
          <p className="text-sm text-muted-foreground">{t(`help.${what}`)}</p>
        </div>
        {what === "badges" ? (
          <BadgeChoices value={badge} onChange={setBadge} />
        ) : (
          <LabelChoices value={labels[what]} onChange={(options) => setLabels({ ...labels, [what]: options })} />
        )}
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
          {what === "badges" ? <BadgePreview {...sheet} {...badge} /> : <Label kind={what} {...sheet} {...labels[what]} />}
        </div>
      </figure>
    </div>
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

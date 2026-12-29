import { useTranslations } from "use-intl";
import { FilterSelect } from "@/components/data/FilterSelect";
import { useUmrahSeasons } from "@/lib/api/queries";
import { isolated } from "@/lib/format";
import { seasonYears } from "@/lib/umrah/season";
import type { SeasonChoice } from "@/lib/umrah/use-season";

/** Chooses the season shown: those in use, the current one, or all of them. */
export function SeasonFilter({ season, current, onChange }: { season: SeasonChoice; current: number; onChange: (season: SeasonChoice) => void }) {
  const t = useTranslations("umrah.season");
  const { data: used = [] } = useUmrahSeasons();
  const seasons = [...new Set([...used, current, ...(season === "" ? [] : [season])])].sort((a, b) => b - a);
  const label = (year: number) => {
    const [from, to] = seasonYears(year);
    return isolated(t("years", { season: String(year), from: String(from), to: String(to) }));
  };
  return (
    <div className="flex items-center gap-2">
      <span aria-hidden className="text-sm font-bold text-muted-foreground">
        {t("label")}
      </span>
      <FilterSelect
        label={t("label")}
        allLabel={t("all")}
        value={String(season)}
        options={seasons.map((year) => ({ value: String(year), label: label(year) }))}
        onChange={(value) => onChange(value === "" ? "" : Number(value))}
      />
    </div>
  );
}

import { Printer } from "lucide-react";
import { useTranslations } from "use-intl";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { listState, PACK_LISTS, type ListOptions, type PackList } from "@/lib/umrah/lists";
import { ListNotes, PassportChoice } from "./ListPanel";
import type { SheetProps } from "./parts";

/**
 * The departure pack: several lists of the group in one print, with the
 * language asked once. Badges and labels are not in it: they go on another
 * paper, at a size that must not change.
 */
export function PackPanel({
  ticked,
  onTick,
  options,
  onChange,
  onPrint,
  onEditTrip,
  pkg,
  settings,
}: Omit<SheetProps, "logo"> & {
  ticked: readonly PackList[];
  onTick: (lists: readonly PackList[]) => void;
  /** Those of the hotels' lists; every hotel is in the pack. */
  options: ListOptions;
  onChange: (options: ListOptions) => void;
  onPrint: (lists: readonly PackList[]) => void;
  /** Left out for those who may not change the programme. */
  onEditTrip?: () => void;
}) {
  const t = useTranslations("umrah.printing");
  const stateOf = (list: PackList) => (list === "manifest" ? "ready" : listState(list, pkg, settings));
  // In the order of the page, whatever the order they were ticked in.
  const chosen = PACK_LISTS.filter((list) => ticked.includes(list) && stateOf(list) === "ready");

  return (
    <div className="min-w-0 space-y-6">
      <ul className="max-w-xl divide-y rounded-xl border">
        {PACK_LISTS.map((list) => {
          const state = stateOf(list);
          const on = chosen.includes(list);
          return (
            <li key={list} className="space-y-3 p-3 text-sm">
              <label className="flex cursor-pointer items-start gap-3 has-disabled:cursor-default">
                <Checkbox
                  checked={on}
                  disabled={state !== "ready"}
                  onCheckedChange={(next) => onTick(next === true ? [...ticked, list] : ticked.filter((other) => other !== list))}
                  className="mt-0.5"
                />
                <span className="min-w-0">
                  <span className="block font-bold">{t(`kinds.${list}`)}</span>
                  <span className="block text-xs text-muted-foreground">
                    {state === "nothing" && list === "incomplete" ? t("lists.nothingMissing") : t(`help.${list}`)}
                  </span>
                </span>
              </label>
              {on && list === "hotels" && <PassportChoice options={options} onChange={onChange} />}
              {list !== "manifest" && (on || (state === "nothing" && list === "hotels")) && (
                <ListNotes list={list} pkg={pkg} settings={settings} stayId={null} onEditTrip={onEditTrip} />
              )}
            </li>
          );
        })}
      </ul>
      <div className="space-y-2">
        <Button size="lg" disabled={chosen.length === 0} onClick={() => onPrint(chosen)} className="max-md:w-full">
          <Printer aria-hidden /> {t("printPack", { count: chosen.length })}
        </Button>
        <p className="max-w-xl text-xs text-muted-foreground">{t("packOneSide")}</p>
      </div>
    </div>
  );
}

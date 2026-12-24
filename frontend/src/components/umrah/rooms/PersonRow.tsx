import { ArrowLeftRight } from "lucide-react";
import { useTranslations } from "use-intl";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import type { Pilgrim } from "@/lib/api/types";
import { businessToday } from "@/lib/format";
import { useRoomLabel } from "@/lib/i18n/use-room-label";
import { isGrown, type AgeRule } from "@/lib/umrah/rooms";
import { ageDay, ageOn } from "@/lib/umrah/travellers";

/** Says what decides where someone sleeps: their sex, a child's age, and the type of room they paid for. */
export function useSleeperText(rule: AgeRule): (pilgrim: Pilgrim) => string {
  const t = useTranslations("umrah.rooms");
  const labels = useTranslations("labels");
  const roomLabel = useRoomLabel();
  return (pilgrim) => {
    const age = isGrown(pilgrim, rule) ? null : ageOn(pilgrim.dateOfBirth, ageDay(rule.trip, businessToday()));
    return [pilgrim.gender && labels(`gender.${pilgrim.gender}`), age !== null && t("age", { age }), roomLabel(pilgrim)].filter(Boolean).join(" · ");
  };
}

/** Someone in a room or waiting for one: ticked to move with others, or moved alone. */
export function PersonRow({
  pilgrim,
  rule,
  ticked,
  onTick,
  onMove,
}: {
  pilgrim: Pilgrim;
  rule: AgeRule;
  ticked: boolean;
  onTick: () => void;
  onMove: () => void;
}) {
  const t = useTranslations("umrah.rooms");
  const text = useSleeperText(rule);
  return (
    <li className="flex items-center gap-1">
      <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3 md:min-h-9">
        <Checkbox checked={ticked} onCheckedChange={onTick} aria-label={t("tick", { name: pilgrim.name })} />
        <span className="min-w-0 text-sm">
          <span className="block font-medium text-gray-800">{pilgrim.name}</span>
          <span className="block text-xs text-muted-foreground">{text(pilgrim)}</span>
        </span>
      </label>
      <Button
        variant="ghost"
        size="icon-sm"
        onClick={onMove}
        aria-haspopup="dialog"
        aria-label={t("move", { name: pilgrim.name })}
        title={t("move", { name: pilgrim.name })}
        className="max-md:size-11"
      >
        <ArrowLeftRight aria-hidden />
      </Button>
    </li>
  );
}

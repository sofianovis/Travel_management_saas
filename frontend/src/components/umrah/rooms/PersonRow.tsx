import { ArrowLeftRight, GripVertical } from "lucide-react";
import { useTranslations } from "use-intl";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import type { Pilgrim } from "@/lib/api/types";
import { businessToday } from "@/lib/format";
import { useRoomLabel } from "@/lib/i18n/use-room-label";
import { isGrown, type AgeRule } from "@/lib/umrah/rooms";
import { ageDay, ageOn } from "@/lib/umrah/travellers";
import { cn } from "cn";
import { useDragged } from "./use-drag";

/** What staff do with the people of this page, wherever they are listed. */
export interface Handling {
  rule: AgeRule;
  ticked: ReadonlySet<string>;
  /** Ticks these people, or takes their ticks off. */
  onTick: (pilgrims: readonly Pilgrim[], on: boolean) => void;
  /** Opens the window that chooses a room for them. */
  onMove: (pilgrim: Pilgrim) => void;
  /** Those the mouse is moving. */
  dragged: ReadonlySet<string>;
  /** The mouse takes them (null: it let go). */
  onDrag: (pilgrim: Pilgrim | null) => void;
}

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

/** Someone in a room or waiting for one: ticked to move with others, moved alone, or dragged with the mouse. */
export function PersonRow({ pilgrim, hand }: { pilgrim: Pilgrim; hand: Handling }) {
  const t = useTranslations("umrah.rooms");
  const text = useSleeperText(hand.rule);
  const ticked = hand.ticked.has(pilgrim.id);
  const mouse = useDragged({ start: () => hand.onDrag(pilgrim), end: () => hand.onDrag(null) });
  return (
    <li {...mouse} className={cn("flex items-center gap-1", mouse && "cursor-grab", hand.dragged.has(pilgrim.id) && "opacity-40")}>
      {mouse && <GripVertical aria-hidden className="-ms-2 size-4 shrink-0 text-gray-300" />}
      <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3 md:min-h-9">
        <Checkbox checked={ticked} onCheckedChange={() => hand.onTick([pilgrim], !ticked)} aria-label={t("tick", { name: pilgrim.name })} />
        <span className="min-w-0 text-sm">
          <span className="block font-medium text-gray-800">{pilgrim.name}</span>
          <span className="block text-xs text-muted-foreground">{text(pilgrim)}</span>
        </span>
      </label>
      <Button
        variant="ghost"
        size="icon-sm"
        onClick={() => hand.onMove(pilgrim)}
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

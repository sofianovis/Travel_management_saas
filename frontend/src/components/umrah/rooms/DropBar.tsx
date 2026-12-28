import type { ReactNode } from "react";
import { useTranslations } from "use-intl";
import type { RoomType } from "@/lib/api/types";
import { ROOM_TYPES } from "@/lib/api/values";
import { ROOM_CAPACITY } from "@/lib/umrah/travellers";
import { cn } from "cn";
import { useDrop } from "./use-drag";

/** While the mouse moves people: a new room for them, or none. It stays in view, wherever the rooms are scrolled to. */
export function DropBar({
  count,
  beds,
  onNewRoom,
  onTakeOut,
}: {
  count: number;
  /** Those they need. */
  beds: number;
  onNewRoom: (type: RoomType) => void;
  /** Null when none of them has a room. */
  onTakeOut: (() => void) | null;
}) {
  const t = useTranslations("umrah.rooms");
  const labels = useTranslations("labels");
  return (
    <div className="sticky bottom-(--bottom-bar) z-10 flex flex-wrap items-center gap-3 border-t border-blue-100 bg-blue-50 px-4 py-3">
      <p role="status" className="text-sm font-bold text-blue-800">
        {t("dropping", { count })}
      </p>
      <div className="flex flex-1 flex-wrap items-center gap-2">
        <span className="text-sm text-blue-800">{t("dropNew")}</span>
        {ROOM_TYPES.filter((type) => ROOM_CAPACITY[type] >= beds).map((type) => (
          <Spot key={type} onDrop={() => onNewRoom(type)}>
            {labels(`roomType.${type}`)}
          </Spot>
        ))}
      </div>
      {onTakeOut && (
        <Spot onDrop={onTakeOut} className="border-gray-400 text-gray-700">
          {t("takeOut")}
        </Spot>
      )}
    </div>
  );
}

function Spot({ onDrop, className, children }: { onDrop: () => void; className?: string; children: ReactNode }) {
  const { over, target } = useDrop(onDrop);
  return (
    <div
      {...target}
      className={cn(
        "rounded-lg border-2 border-dashed border-blue-300 bg-card px-4 py-2 text-sm font-bold text-blue-800",
        className,
        over && "border-solid bg-blue-100",
      )}
    >
      {children}
    </div>
  );
}

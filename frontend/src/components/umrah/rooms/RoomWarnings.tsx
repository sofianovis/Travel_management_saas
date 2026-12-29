import { TriangleAlert } from "lucide-react";
import { useTranslations } from "use-intl";
import type { Pilgrim } from "@/lib/api/types";
import { isolated } from "@/lib/format";
import { needsCheck, type RoomCheck } from "@/lib/umrah/rooms";
import { cn } from "cn";

/** What staff should look at in a room; nothing is forbidden. */
export function RoomWarnings({ check, className }: { check: RoomCheck<Pilgrim>; className?: string }) {
  const t = useTranslations("umrah.rooms.warn");
  const labels = useTranslations("labels");
  const common = useTranslations("common");
  if (!needsCheck(check)) return null;
  const { strangers, paidAnother, lackSex } = check;
  const names = (people: Pilgrim[]) => people.map((p) => isolated(p.name)).join(common("comma"));
  return (
    <div className={cn("space-y-1 text-xs font-bold", className)}>
      {strangers && (
        <p className="flex gap-1.5 text-red-600">
          <TriangleAlert aria-hidden className="size-4 shrink-0" /> <span>{t("strangers", { names: names(strangers) })}</span>
        </p>
      )}
      {lackSex.length > 0 && <p className="text-orange-700">{t("lackSex", { names: names(lackSex) })}</p>}
      {paidAnother.length > 0 && (
        <p className="text-orange-700">
          {t("paidAnother", {
            names: paidAnother.map((p) => `${isolated(p.name)} (${labels(`roomType.${p.roomType}`)})`).join(common("comma")),
          })}
        </p>
      )}
    </div>
  );
}

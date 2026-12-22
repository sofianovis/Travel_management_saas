"use client";

import { BedDouble } from "lucide-react";
import { useTranslations } from "use-intl";
import type { Pilgrim } from "@/lib/api/types";
import { ROOM_TYPES } from "@/lib/api/values";
import { ROOM_CAPACITY, takesBed } from "@/lib/umrah/travellers";
import { roomsOf } from "./umrah-utils";

/** Who sleeps where: each numbered room with its free beds, then those without a room yet. Those without a bed do not fill a room. */
export function RoomList({ pilgrims }: { pilgrims: Pilgrim[] }) {
  const t = useTranslations("umrah");
  const labels = useTranslations("labels");
  const common = useTranslations("common");
  if (pilgrims.length === 0) return <p className="py-16 text-center text-sm text-muted-foreground">{t("manifest.empty")}</p>;
  const rooms = roomsOf(pilgrims);
  const waiting = pilgrims.filter((p) => !p.roomNumber);
  const noBed = waiting.filter((p) => !takesBed(p.kind));

  return (
    <div className="space-y-6 p-6">
      {waiting.length > 0 && (
        <section>
          <h2 className="mb-3 text-sm font-bold">{t("rooms.waiting", { count: waiting.length })}</h2>
          <ul className="space-y-1 text-sm text-gray-600">
            {ROOM_TYPES.map((type) => {
              const names = waiting.filter((p) => takesBed(p.kind) && p.roomType === type).map((p) => p.name);
              return names.length > 0 ? (
                <li key={type}>
                  <span className="font-bold text-gray-800">{t("rooms.group", { type: labels(`roomType.${type}`), count: names.length })}</span>{" "}
                  {names.join(common("comma"))}
                </li>
              ) : null;
            })}
            {noBed.length > 0 && (
              <li>
                <span className="font-bold text-gray-800">{t("rooms.group", { type: t("rooms.noBed"), count: noBed.length })}</span>{" "}
                {noBed.map((p) => p.name).join(common("comma"))}
              </li>
            )}
          </ul>
          <p className="mt-2 text-xs text-muted-foreground">{t("rooms.help")}</p>
        </section>
      )}
      {rooms.length > 0 && (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {rooms.map(([number, people]) => {
            const sleepers = people.filter((p) => takesBed(p.kind));
            // Its type is the one its beds were sold as; unknown while only children without a bed are in it.
            const type = sleepers[0]?.roomType;
            const free = type ? ROOM_CAPACITY[type] - sleepers.length : 0;
            return (
              <li key={number} className="rounded-xl border p-4">
                <p className="mb-2 flex items-center justify-between gap-2 text-sm">
                  <span className="flex items-center gap-2 font-bold">
                    <BedDouble aria-hidden className="size-4 text-primary" />{" "}
                    {type ? t("rooms.room", { number, type: labels(`roomType.${type}`) }) : t("rooms.untyped", { number })}
                  </span>
                  {type && (
                    <span className={free > 0 ? "text-xs text-orange-700" : "text-xs text-green-700"}>
                      {free > 0 ? t("rooms.free", { count: free }) : t("rooms.full")}
                    </span>
                  )}
                </p>
                <ul className="space-y-1 text-sm text-gray-600">
                  {people.map((p) => (
                    <li key={p.id}>
                      {p.name} {p.kind !== "adult" && <span className="text-xs text-muted-foreground">({labels(`pilgrimKind.${p.kind}`)})</span>}
                    </li>
                  ))}
                </ul>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

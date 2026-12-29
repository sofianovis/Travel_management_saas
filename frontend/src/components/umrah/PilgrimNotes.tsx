"use client";

import { useTranslations } from "use-intl";
import type { Pilgrim, UmrahPackageDetail } from "@/lib/api/types";
import { usePaperText } from "@/lib/i18n/use-paper-text";
import { useRoomName } from "@/lib/i18n/use-room-name";
import { useStayCity } from "@/lib/i18n/use-stay-city";
import { paperWarnings } from "@/lib/umrah/papers";
import { stayNames } from "@/lib/umrah/rooms";
import { cn } from "cn";

/** Their room in each hotel; nothing where they have none yet. */
export function SleepsIn({ pilgrim, pkg }: { pilgrim: Pilgrim; pkg: UmrahPackageDetail }) {
  const t = useTranslations("umrah.manifest");
  const cityOf = useStayCity();
  const roomName = useRoomName();
  const names = stayNames(pkg.stays, cityOf);
  return pkg.rooms
    .filter((room) => room.pilgrimIds.includes(pilgrim.id))
    .map((room) => (
      <p key={room.id} className="mt-1 text-xs text-muted-foreground">
        {t("roomAt", { stay: names.get(room.stayId) ?? "", room: roomName(room) })}
      </p>
    ));
}

/** What does not suit the dates of the trip: red when the trip cannot go ahead like this, orange when it is to follow. */
export function PaperWarnings({ pilgrim, trip, className }: { pilgrim: Pilgrim; trip: UmrahPackageDetail; className?: string }) {
  const paperText = usePaperText();
  return paperWarnings(pilgrim, trip).map(({ kind, serious }) => (
    // Narrow, so a long warning does not push the contract button off the screen.
    <p
      key={kind}
      className={cn("max-w-40 text-xs font-bold text-balance whitespace-normal", serious ? "text-red-600" : "text-orange-700", className)}
    >
      {paperText(kind, pilgrim)}
    </p>
  ));
}

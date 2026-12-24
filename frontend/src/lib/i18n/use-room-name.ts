import { useTranslations } from "use-intl";
import type { UmrahRoom } from "@/lib/api/types";
import { isolated } from "@/lib/format";

/** "Room 412", or "Provisional room 3" until the hotel gives its number. */
export function useRoomName(): (room: Pick<UmrahRoom, "number" | "position">) => string {
  const t = useTranslations("umrah.rooms");
  return ({ number, position }) => (number ? t("name", { number: isolated(number) }) : t("provisional", { number: String(position) }));
}

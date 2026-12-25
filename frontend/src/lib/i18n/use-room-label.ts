import { useTranslations } from "use-intl";
import { takesBed, type Traveller } from "@/lib/umrah/travellers";

/**
 * Where an Umrah traveller sleeps, for lists and contracts: the room type of
 * an adult, with the kind beside it for a child, and the kind alone for those
 * without a bed.
 */
export function useRoomLabel(): (traveller: Traveller) => string {
  const labels = useTranslations("labels");
  return ({ kind, roomType }) => {
    if (!takesBed(kind)) return labels(`pilgrimKind.${kind}`);
    const room = labels(`roomType.${roomType}`);
    return kind === "adult" ? room : `${room} · ${labels(`pilgrimKind.${kind}`)}`;
  };
}

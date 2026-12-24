import { useTranslations } from "use-intl";
import type { Pilgrim } from "@/lib/api/types";
import { isolated } from "@/lib/format";

/** "Karim Benali (husband)": the person chosen on the trip, for the list and the printed documents; null when nobody is. */
export function useMahramText(): (pilgrim: Pilgrim, everyone: readonly Pilgrim[]) => string | null {
  const relation = useTranslations("labels.mahramRelation");
  return (pilgrim, everyone) => {
    const mahram = everyone.find((p) => p.id === pilgrim.mahramId);
    return mahram && pilgrim.mahramRelation ? `${isolated(mahram.name)} (${relation(pilgrim.mahramRelation)})` : null;
  };
}

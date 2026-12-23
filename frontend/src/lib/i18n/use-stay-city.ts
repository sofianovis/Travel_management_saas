import { useTranslations } from "use-intl";
import type { UmrahStay } from "@/lib/api/types";
import { isolated } from "@/lib/format";

/** The city of a hotel stay: its translated name, or the one typed for another city. */
export function useStayCity(): (stay: Pick<UmrahStay, "city" | "otherCity">) => string {
  const labels = useTranslations("labels.stayCity");
  return ({ city, otherCity }) => (city === "other" && otherCity ? isolated(otherCity) : labels(city));
}

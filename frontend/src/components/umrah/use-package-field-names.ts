import { useTranslations } from "use-intl";
import type { PackageStatus } from "@/lib/api/types";
import { ROOM_TYPES } from "@/lib/api/values";
import { useMoney } from "@/lib/i18n/use-money";
import type { FieldNames } from "@/lib/saving/save";
import { HOTEL_COST, KIND_PRICE, ROOM_PRICE } from "@/lib/umrah/travellers";

/** The programme's fields as its form calls them, for the question about a colleague's change. */
export function usePackageFieldNames(): FieldNames {
  const t = useTranslations("umrah.form");
  const labels = useTranslations("labels");
  const flights = useTranslations("umrahFlights");
  const money = useMoney();
  const amount = (label: string) => ({ label, text: (value: unknown) => money(Number(value)) });
  const byRoom = (fields: typeof ROOM_PRICE | typeof HOTEL_COST, title: string) =>
    Object.fromEntries(ROOM_TYPES.map((room) => [fields[room], amount(`${title} · ${labels(`roomType.${room}`)}`)]));
  return {
    name: t("name"),
    status: { label: t("status"), text: (value) => labels(`packageStatus.${value as PackageStatus}`) },
    season: t("season"),
    capacity: t("capacity"),
    flightId: { label: flights("programme.title"), text: null },
    airline: t("airline"),
    departure: t("departure"),
    departureTime: t("departureTime"),
    departurePort: t("departurePort"),
    returnDate: t("return"),
    returnTime: t("returnTime"),
    arrivalPort: t("arrivalPort"),
    guideName: t("guide"),
    guidePhone: t("guidePhone"),
    guidePhoneSaudi: t("guidePhoneSaudi"),
    stays: { label: t("hotels"), text: null },
    ...byRoom(ROOM_PRICE, t("prices")),
    ...Object.fromEntries(
      (["child_bed", "child_no_bed", "infant"] as const).map((kind) => [
        KIND_PRICE[kind],
        amount(`${t("prices")} · ${labels(`pilgrimKind.${kind}`)}`),
      ]),
    ),
    costFlight: amount(t("flight")),
    costFlightInfant: amount(t("flightInfant")),
    costVisa: amount(t("visa")),
    ...byRoom(HOTEL_COST, t("hotelCosts")),
  };
}

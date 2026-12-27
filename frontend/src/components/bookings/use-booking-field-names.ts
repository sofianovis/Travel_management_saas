import { useTranslations } from "use-intl";
import type { BookingStatus, BookingType } from "@/lib/api/types";
import { useMoney } from "@/lib/i18n/use-money";
import type { FieldNames } from "@/lib/saving/save";

/** The booking's fields as the form calls them, for the question about a colleague's change. */
export function useBookingFieldNames(): FieldNames {
  const t = useTranslations("bookings.form");
  const labels = useTranslations("labels");
  const money = useMoney();
  const amount = (value: unknown) => money(Number(value));
  return {
    customerName: t("customer"),
    phone: t("phone"),
    type: { label: t("type"), text: (value) => labels(`bookingType.${value as BookingType}`) },
    destination: t("destination"),
    provider: t("provider"),
    date: t("travelDate"),
    returnDate: t("returnDate"),
    pnr: t("pnr"),
    status: { label: t("status"), text: (value) => labels(`bookingStatus.${value as BookingStatus}`) },
    passengers: t("passengers"),
    cost: { label: t("cost"), text: amount },
    amount: { label: t("amount"), text: amount },
    payBefore: t("payBefore"),
    attachmentFileId: { label: t("attachment"), text: null },
    notes: t("notes"),
  };
}

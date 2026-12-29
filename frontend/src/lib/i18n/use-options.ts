import { useTranslations } from "use-intl";
import type { Messages } from "./messages";

type Labels = Messages["labels"];

/**
 * `{ value, label }` pairs for selects and filters, in the order given:
 * `options("bookingStatus", BOOKING_STATUSES)`. Names come from "labels".
 */
export function useOptions() {
  const t = useTranslations("labels");
  return <Group extends keyof Labels, Value extends keyof Labels[Group] & string>(group: Group, values: readonly Value[]) =>
    values.map((value) => ({ value, label: t(`${group}.${value}` as Parameters<typeof t>[0]) }));
}

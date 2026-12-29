import { useTranslations } from "use-intl";
import { PILGRIM_KINDS, ROOM_TYPES } from "@/lib/api/values";
import { packagePrice, type PackagePrices } from "@/lib/umrah/travellers";

export interface ListedPrice {
  label: string;
  price: number;
}

/** What a programme sells, per person: an adult by room type, then children and infants. Only the prices that are set. */
export function usePriceList(): (pkg: PackagePrices) => { rooms: ListedPrice[]; others: ListedPrice[] } {
  const labels = useTranslations("labels");
  const sold = (entry: { label: string; price: number | null }): entry is ListedPrice => entry.price !== null;
  return (pkg) => ({
    rooms: ROOM_TYPES.map((roomType) => ({ label: labels(`roomType.${roomType}`), price: packagePrice(pkg, { kind: "adult", roomType }) })).filter(
      sold,
    ),
    // The room does not change the price of the others.
    others: PILGRIM_KINDS.filter((kind) => kind !== "adult")
      .map((kind) => ({ label: labels(`pilgrimKind.${kind}`), price: packagePrice(pkg, { kind, roomType: "quad" }) }))
      .filter(sold),
  });
}

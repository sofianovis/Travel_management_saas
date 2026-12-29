import type { ListKind, ListOptions } from "@/lib/umrah/lists";
import type { SheetProps } from "../parts";
import { AirportList } from "./AirportList";
import { BusLists } from "./BusLists";
import { HotelLists } from "./HotelLists";
import { IncompleteList } from "./IncompleteList";

/** One of the lists of the print centre (phase 2, piece 8, step C). */
export function ListSheet({ list, options, ...sheet }: SheetProps & { list: ListKind; options: ListOptions }) {
  switch (list) {
    case "hotels":
      return <HotelLists {...sheet} options={options} />;
    case "buses":
      return <BusLists {...sheet} />;
    case "airport":
      return <AirportList {...sheet} />;
    case "incomplete":
      return <IncompleteList {...sheet} />;
  }
}

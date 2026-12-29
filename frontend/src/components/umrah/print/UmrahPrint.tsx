"use client";

import { useIsFetching } from "@tanstack/react-query";
import { useLetterhead } from "@/components/data/AgencyPrint";
import { PrintSheet } from "@/components/data/PrintSheet";
import { umrahPackageKey } from "@/lib/api/queries";
import type { Pilgrim, UmrahBooking, UmrahPackageDetail } from "@/lib/api/types";
import type { LabelKind, LabelOptions } from "@/lib/umrah/labels";
import type { ListKind, ListOptions, PackList } from "@/lib/umrah/lists";
import { BadgePrint } from "./BadgePrint";
import type { BadgeOptions } from "./BadgeSheet";
import { ContractSheet } from "./ContractSheet";
import { LabelSheet } from "./LabelSheet";
import { ListSheet } from "./lists/ListSheet";
import { ManifestSheet } from "./ManifestSheet";
import { OfferSheet } from "./OfferSheet";

/**
 * What to print: the whole manifest; a contract, for one pilgrim or (without
 * `pilgrim`) for everyone on the booking; the offer, on paper or as a picture;
 * the badges or labels of these people; a list of the whole group; or several
 * of those together.
 */
export type PrintJob =
  | { kind: "manifest" }
  | { kind: "contract"; booking: UmrahBooking; pilgrim?: Pilgrim }
  | { kind: "offer"; picture: boolean }
  | { kind: "badges"; people: readonly Pilgrim[]; options: BadgeOptions }
  | { kind: "labels"; label: LabelKind; people: readonly Pilgrim[]; options: LabelOptions }
  | { kind: "list"; list: ListKind; options: ListOptions }
  | { kind: "pack"; lists: readonly PackList[]; options: ListOptions };

/** Prints one of a package's documents, then calls `onDone`. Their styles are inline (see PrintSheet). */
export function UmrahPrint({ job, pkg, onDone }: { job: PrintJob; pkg: UmrahPackageDetail; onDone: () => void }) {
  const { settings, logo, ready } = useLetterhead();
  // After a change of price, the booking is read again.
  const reading = useIsFetching({ queryKey: umrahPackageKey(pkg.id) }) > 0;
  const agency = { settings, logo };
  switch (job.kind) {
    case "manifest":
      return (
        <PrintSheet title={pkg.name} ready={ready} onDone={onDone}>
          <ManifestSheet pkg={pkg} {...agency} />
        </PrintSheet>
      );
    case "contract": {
      // As they are now: the button may be pressed while a price is being saved.
      const booking = pkg.bookings.find(({ id }) => id === job.booking.id) ?? job.booking;
      const pilgrim = job.pilgrim && (pkg.pilgrims.find(({ id }) => id === job.pilgrim?.id) ?? job.pilgrim);
      return (
        <PrintSheet
          title={(t) => t("print.umrah.contract.fileName", { name: pilgrim?.name ?? booking.reference })}
          ready={ready && !reading}
          onDone={onDone}
        >
          <ContractSheet pkg={pkg} booking={booking} pilgrim={pilgrim} {...agency} />
        </PrintSheet>
      );
    }
    case "badges":
      return <BadgePrint people={job.people} options={job.options} pkg={pkg} {...agency} ready={ready} onDone={onDone} />;
    case "labels": {
      const { label, people, options } = job;
      return (
        <PrintSheet title={(t) => t(`print.umrah.label.fileName.${label}`, { name: pkg.name })} output="sheets" ready={ready} onDone={onDone}>
          <LabelSheet kind={label} people={people} {...options} pkg={pkg} {...agency} />
        </PrintSheet>
      );
    }
    case "list": {
      const { list, options } = job;
      const hotel = list === "hotels" && pkg.stays.find(({ id }) => id === options.stayId)?.hotel;
      return (
        <PrintSheet title={(t) => t(`print.umrah.list.${list}.fileName`, { name: hotel || pkg.name })} ready={ready} onDone={onDone}>
          <ListSheet list={list} options={options} pkg={pkg} {...agency} />
        </PrintSheet>
      );
    }
    case "pack":
      return (
        <PrintSheet title={(t) => t("print.umrah.list.packFileName", { name: pkg.name })} ready={ready} onDone={onDone}>
          {job.lists.map((list) =>
            list === "manifest" ? (
              <ManifestSheet key={list} pkg={pkg} {...agency} />
            ) : (
              <ListSheet key={list} list={list} options={job.options} pkg={pkg} {...agency} />
            ),
          )}
        </PrintSheet>
      );
    case "offer":
      return (
        <PrintSheet title={pkg.name} output={job.picture ? "picture" : "onePage"} ready={ready} onDone={onDone}>
          <OfferSheet pkg={pkg} {...agency} />
        </PrintSheet>
      );
  }
}

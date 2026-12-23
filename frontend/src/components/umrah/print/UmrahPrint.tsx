"use client";

import { useLetterhead } from "@/components/data/AgencyPrint";
import { PrintSheet } from "@/components/data/PrintSheet";
import type { Pilgrim, UmrahBooking, UmrahPackageDetail } from "@/lib/api/types";
import { ContractSheet } from "./ContractSheet";
import { ManifestSheet } from "./ManifestSheet";
import { OfferSheet } from "./OfferSheet";

/**
 * What to print: the whole manifest; a contract, for one pilgrim or (without
 * `pilgrim`) for everyone on the booking; or the offer, on paper or as a picture.
 */
export type PrintJob = { kind: "manifest" } | { kind: "contract"; booking: UmrahBooking; pilgrim?: Pilgrim } | { kind: "offer"; picture: boolean };

/** Prints one of a package's documents, then calls `onDone`. Their styles are inline (see PrintSheet). */
export function UmrahPrint({ job, pkg, onDone }: { job: PrintJob; pkg: UmrahPackageDetail; onDone: () => void }) {
  const { settings, logo, ready } = useLetterhead();
  const agency = { settings, logo };
  switch (job.kind) {
    case "manifest":
      return (
        <PrintSheet title={pkg.name} ready={ready} onDone={onDone}>
          <ManifestSheet pkg={pkg} {...agency} />
        </PrintSheet>
      );
    case "contract": {
      const { booking, pilgrim } = job;
      return (
        <PrintSheet title={(t) => t("print.umrah.contract.fileName", { name: pilgrim?.name ?? booking.reference })} ready={ready} onDone={onDone}>
          <ContractSheet pkg={pkg} booking={booking} pilgrim={pilgrim} {...agency} />
        </PrintSheet>
      );
    }
    case "offer":
      return (
        <PrintSheet title={pkg.name} output={job.picture ? "picture" : "onePage"} ready={ready} onDone={onDone}>
          <OfferSheet pkg={pkg} {...agency} />
        </PrintSheet>
      );
  }
}

"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useTranslations } from "use-intl";
import { PaymentDialog } from "@/components/payments/PaymentDialog";
import { useCan } from "@/components/shell/SessionContext";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { TabsContent } from "@/components/ui/tabs";
import { errorMessage } from "@/lib/api/client";
import { useAgencySettings, useUmrahPackage } from "@/lib/api/queries";
import type { Pilgrim, UmrahBooking, UmrahPackageDetail } from "@/lib/api/types";
import { packageFiles } from "@/lib/umrah/documents";
import { askedNow } from "@/lib/payments/due";
import { textMatcher } from "@/lib/search-text";
import { useListTop } from "@/components/data/use-list-top";
import { ReadFailed } from "@/components/data/ReadFailed";
import { FollowUp } from "./follow-up/FollowUp";
import { Manifest } from "./Manifest";
import { OfferFormDialog } from "./OfferFormDialog";
import { InstalmentsDialog } from "./InstalmentsDialog";
import { BookingFilters, PackageBookings } from "./PackageBookings";
import { PackageFormDialog } from "./PackageFormDialog";
import { PackageOffer } from "./PackageOffer";
import { ProgrammeTabs } from "./ProgrammeTabs";
import { ProgrammeTop } from "./ProgrammeTop";
import { Rooms } from "./rooms/Rooms";
import { TermsFormDialog } from "./TermsFormDialog";
import { UmrahBookingDialog } from "./UmrahBookingDialog";
import { WithdrawDialog } from "./WithdrawDialog";
import { PrintCentre } from "./print/PrintCentre";
import { UmrahPrint, type PrintJob } from "./print/UmrahPrint";
import { UMRAH_KEYS, type ProgrammeTab } from "./umrah-utils";
import { useProgrammeAddress } from "./use-programme-address";

/** One package: its money, offer, bookings, manifest and rooms. */
export function PackageView({ id }: { id: string }) {
  const t = useTranslations("umrah.package");
  const { data: pkg, error } = useUmrahPackage(id);

  return (
    <div>
      {/* Once read, its place is beside the name. */}
      {!pkg && (
        <Button variant="ghost" size="sm" asChild className="mb-4">
          <Link href="/hajj-umrah">
            <ArrowLeft aria-hidden className="rtl:rotate-180" /> {t("all")}
          </Link>
        </Button>
      )}
      {pkg ? (
        <PackageContent pkg={pkg} />
      ) : error ? (
        <ReadFailed error={error} className="rounded-2xl border bg-card py-16">
          {errorMessage(error, t("loadFailed"))}
        </ReadFailed>
      ) : (
        <div className="space-y-4">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-80 w-full" />
        </div>
      )}
    </div>
  );
}

function PackageContent({ pkg }: { pkg: UmrahPackageDetail }) {
  const [editing, setEditing] = useState(false);
  const [editingOffer, setEditingOffer] = useState(false);
  const [editingTerms, setEditingTerms] = useState(false);
  const [booking, setBooking] = useState(false);
  const [paying, setPaying] = useState<UmrahBooking | null>(null);
  const [dating, setDating] = useState<UmrahBooking | null>(null);
  const [withdrawing, setWithdrawing] = useState<UmrahBooking | null>(null);
  const [printing, setPrinting] = useState<PrintJob | null>(null);
  const address = useProgrammeAddress();
  const [lists, toTop] = useListTop();
  const { data: settings, error: settingsError } = useAgencySettings();
  const asked = settings?.pilgrimDocuments;
  const followed = settings?.followUpSteps ?? [];
  const files = useMemo(() => packageFiles(pkg, asked), [pkg, asked]);

  const manage = useCan()("umrah.manage");

  // A link to the follow-up of an agency that no longer uses it, once its settings say so.
  const tab = address.tab === "followUp" && settings && followed.length === 0 ? "bookings" : address.tab;
  const followUp = followed.length > 0 || tab === "followUp";
  const openTab = (next: ProgrammeTab) => {
    address.open(next);
    toTop();
  };
  const search = (text: string) => {
    address.setText(text);
    toTop();
  };

  const matches = textMatcher(address.text);
  const shownBookings = pkg.bookings.filter(
    (b) =>
      (!address.late || b.late) &&
      (!address.text.trim() ||
        matches(
          [
            b.reference,
            ...[b.customer, ...pkg.pilgrims.filter((p) => p.bookingId === b.id)].flatMap((who) => [who.name, who.nameLatin, who.passport]),
          ],
          [b.customer.phone],
        )),
  );
  const bookingFilters = pkg.bookings.length > 0 && (
    <BookingFilters
      late={pkg.bookings.filter((b) => b.late).length}
      onlyLate={address.late}
      onOnlyLate={(late) => {
        address.filter({ late });
        toTop();
      }}
      search={address.text}
      onSearch={search}
    />
  );

  const printPilgrimContract = (pilgrim: Pilgrim) => {
    const ofPilgrim = pkg.bookings.find((b) => b.id === pilgrim.bookingId);
    if (ofPilgrim) setPrinting({ kind: "contract", booking: ofPilgrim, pilgrim });
  };

  return (
    <>
      <ProgrammeTop
        pkg={pkg}
        files={files}
        followed={followed}
        onBook={() => setBooking(true)}
        onEdit={manage ? () => setEditing(true) : undefined}
        onPrintList={() => setPrinting({ kind: "manifest" })}
        onIncomplete={() => {
          address.open("manifest", "incomplete");
          lists.current?.scrollIntoView({ behavior: "smooth" });
        }}
      />

      {/* The tabs stay at the top of the screen: the column names, and what the keyboard goes to, stop under them. */}
      <section
        ref={lists}
        className="scroll-mt-(--page-top) overflow-clip rounded-2xl border border-gray-100 bg-card shadow-sm [--list-top:calc(var(--page-top)+var(--bar,3.5rem))] [&_:where([role=tabpanel]_:is(a,button,input,textarea,[tabindex]))]:scroll-mt-[calc(var(--list-top)+0.5rem)]"
      >
        <ProgrammeTabs
          tab={tab}
          onOpen={openTab}
          bookings={pkg.bookings.length}
          pilgrims={pkg.pilgrims.length}
          followUp={followUp}
          beside={tab === "bookings" && bookingFilters && <div className="min-w-0 flex-1 max-xl:hidden">{bookingFilters}</div>}
        >
          <TabsContent value="bookings">
            {/* Beside the tabs when there is room. */}
            {bookingFilters && <div className="border-b p-3 xl:hidden">{bookingFilters}</div>}
            <PackageBookings
              pkg={pkg}
              shown={shownBookings}
              followContracts={!!asked?.includes("contract")}
              onBook={pkg.status === "open" ? () => setBooking(true) : undefined}
              onPay={setPaying}
              onDates={setDating}
              onWithdraw={setWithdrawing}
              onContract={(b) => setPrinting({ kind: "contract", booking: b })}
            />
          </TabsContent>
          <TabsContent value="manifest">
            <Manifest
              pkg={pkg}
              files={files}
              search={address.text}
              onSearch={search}
              shownFiles={address.files}
              onShowFiles={(files) => address.filter({ files })}
              withoutMahram={address.alone}
              onWithoutMahram={(alone) => address.filter({ alone })}
              onBook={pkg.status === "open" ? () => setBooking(true) : undefined}
              onContract={printPilgrimContract}
            />
          </TabsContent>
          {followUp && (
            <TabsContent value="followUp">
              {settings ? (
                <FollowUp pkg={pkg} followed={followed} />
              ) : settingsError ? (
                <ReadFailed error={settingsError} />
              ) : (
                <Skeleton className="m-4 h-60" />
              )}
            </TabsContent>
          )}
          <TabsContent value="rooms">
            <Rooms pkg={pkg} onAddHotels={manage ? () => setEditing(true) : undefined} />
          </TabsContent>
          <TabsContent value="offer">
            <PackageOffer
              pkg={pkg}
              onPrint={(picture) => setPrinting({ kind: "offer", picture })}
              onEditTrip={manage ? () => setEditing(true) : undefined}
              onEditOffer={manage ? () => setEditingOffer(true) : undefined}
              onEditTerms={manage ? () => setEditingTerms(true) : undefined}
            />
          </TabsContent>
          <TabsContent value="print">
            <PrintCentre pkg={pkg} onPrint={setPrinting} onEditTrip={manage ? () => setEditing(true) : undefined} />
          </TabsContent>
        </ProgrammeTabs>
      </section>

      <PackageFormDialog target={editing ? { kind: "edit", pkg } : null} onClose={() => setEditing(false)} />
      <OfferFormDialog pkg={pkg} open={editingOffer} onClose={() => setEditingOffer(false)} />
      <TermsFormDialog pkg={pkg} open={editingTerms} onClose={() => setEditingTerms(false)} />
      <UmrahBookingDialog packageId={booking ? pkg.id : null} onClose={() => setBooking(false)} />
      <PaymentDialog
        target={
          paying && {
            id: paying.id,
            reference: paying.reference,
            customerName: paying.customer.name,
            phone: paying.customer.phone,
            shown: paying,
            asked: askedNow(paying),
            method: paying.paymentMethod,
            endpoint: `/umrah/bookings/${paying.id}/payments`,
          }
        }
        invalidate={UMRAH_KEYS}
        onClose={() => setPaying(null)}
      />
      <InstalmentsDialog booking={dating} departure={pkg.departure} onClose={() => setDating(null)} />
      <WithdrawDialog booking={withdrawing} pilgrims={pkg.pilgrims} onClose={() => setWithdrawing(null)} />
      {printing && <UmrahPrint job={printing} pkg={pkg} onDone={() => setPrinting(null)} />}
    </>
  );
}

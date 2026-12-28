"use client";

import { Edit2, SquareUser, User, X } from "lucide-react";
import { useTranslations } from "use-intl";
import { SecureImage } from "@/components/SecureImage";
import { ReadFailed } from "@/components/data/ReadFailed";
import { GoLink } from "@/components/shell/GoLink";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useCustomer } from "@/lib/api/queries";
import type { CustomerDetail } from "@/lib/api/types";
import { useStoredLabels } from "@/lib/i18n/use-stored-labels";
import {
  BlacklistNotice,
  ContactSection,
  FamilySection,
  HealthSection,
  IdentitySection,
  NotesSection,
  ScansSection,
  TripsSection,
} from "./customer-sections";
import { CustomerTypeBadge } from "./customer-utils";

/**
 * A customer's file in a window, to look at without leaving what is being done
 * (a list to import, a pilgrim's documents). Their money and bookings are on
 * their page, one link away.
 */
export function CustomerProfileDialog({
  customerId,
  onClose,
  onEdit,
}: {
  customerId: string | null;
  onClose: () => void;
  onEdit: (customer: CustomerDetail) => void;
}) {
  const t = useTranslations("customers.profile");
  const { data: customer, error } = useCustomer(customerId);

  return (
    <Dialog open={customerId !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent showCloseButton={!customer} className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl">
        {!customer ? (
          <div className="space-y-4 p-6">
            <DialogTitle className="sr-only">{t("title")}</DialogTitle>
            {error ? <ReadFailed error={error}>{t("loadFailed")}</ReadFailed> : <Skeleton className="h-40 w-full" />}
          </div>
        ) : (
          <Profile customer={customer} onEdit={() => onEdit(customer)} onClose={onClose} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function Profile({ customer, onEdit, onClose }: { customer: CustomerDetail; onEdit: () => void; onClose: () => void }) {
  const t = useTranslations("customers.profile");
  const common = useTranslations("common");
  const stored = useStoredLabels();

  return (
    <>
      <header className="shrink-0 bg-gradient-to-l from-gray-900 to-gray-800 p-6 text-white">
        <div className="flex items-start gap-4 sm:gap-6">
          <div className="flex size-16 shrink-0 sm:size-24 items-center justify-center overflow-hidden rounded-2xl border-4 border-white/20 bg-gray-100">
            {customer.photoFile ? (
              <SecureImage
                fileId={customer.photoFile.id}
                alt={t("photoAlt", { name: customer.name })}
                className="size-full object-cover"
                fallback={<User size={40} className="text-gray-500" />}
              />
            ) : (
              <User size={40} className="text-gray-500" aria-hidden />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="mb-2 flex flex-wrap items-center gap-3">
              <DialogTitle className="text-xl font-bold sm:text-2xl text-white">{customer.name}</DialogTitle>
              <CustomerTypeBadge type={customer.type} />
            </div>
            <DialogDescription dir="ltr" className="mb-3 text-page-start font-mono tracking-widest text-gray-300 uppercase">
              {customer.nameLatin || "—"}
            </DialogDescription>
            <div className="flex flex-wrap gap-2">
              {customer.tags.map((tag) => (
                <span key={tag} className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs">
                  #{stored.tag(tag)}
                </span>
              ))}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button variant="secondary" size="sm" onClick={onEdit}>
              <Edit2 aria-hidden /> {common("edit")}
            </Button>
            {/* The dialog's own close button is dark and would vanish on this header. */}
            <DialogClose asChild>
              <Button variant="ghost" size="icon-sm" aria-label={common("close")} className="text-white hover:bg-white/20 hover:text-white">
                <X aria-hidden />
              </Button>
            </DialogClose>
          </div>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto bg-gray-50 p-6">
        <BlacklistNotice customer={customer} />
        <Button asChild variant="outline" size="sm" className="mb-6 bg-white">
          <GoLink href={`/customers/${customer.id}`} onHere={onClose}>
            <SquareUser aria-hidden /> {t("wholePage")}
          </GoLink>
        </Button>
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          <div className="space-y-6 md:col-span-2">
            <IdentitySection customer={customer} />
            <TripsSection customer={customer} onHere={onClose} />
            <FamilySection customer={customer} />
          </div>
          <div className="space-y-6">
            <ContactSection customer={customer} />
            <HealthSection customer={customer} />
            <NotesSection
              customer={customer}
              most={3}
              action={
                (customer.followUps?.length ?? 0) > 3 && (
                  <Button variant="link" size="sm" className="mt-2 w-full" onClick={onEdit}>
                    {t("allFollowUps", { count: customer.followUps?.length ?? 0 })}
                  </Button>
                )
              }
            />
            <ScansSection customer={customer} />
          </div>
        </div>
      </div>
    </>
  );
}

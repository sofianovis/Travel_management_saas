"use client";

import type { ReactNode } from "react";
import { toast } from "sonner";
import {
  Activity,
  Briefcase,
  CheckCircle,
  Copy,
  CreditCard,
  Edit2,
  FileText,
  History,
  Phone,
  PlaneTakeoff,
  ShieldAlert,
  Syringe,
  User,
  Users2,
  X,
} from "lucide-react";
import { useTranslations } from "use-intl";
import { SecureImage } from "@/components/SecureImage";
import { Day, DayTime } from "@/components/data/Day";
import { ReadFailed } from "@/components/data/ReadFailed";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useCustomer, useCustomerSummary } from "@/lib/api/queries";
import type { CustomerDetail, TransactionType } from "@/lib/api/types";
import { copyText } from "@/lib/clipboard";
import { familyMembersOf } from "@/lib/family";
import { isPdf, openFile } from "@/lib/files";
import { BLACKLIST_TAG } from "@/lib/forms/customer";
import type { StoredFileSummary } from "@/lib/files";
import { businessToday, dayFirst, isolated, isolatedDay, whatsappUrl } from "@/lib/format";
import { useMoney } from "@/lib/i18n/use-money";
import { useRoomLabel } from "@/lib/i18n/use-room-label";
import { useStoredLabels } from "@/lib/i18n/use-stored-labels";
import { useNotes } from "@/lib/notes";
import { fullAddress } from "@/lib/umrah/contract";
import { vaccineEnd } from "@/lib/umrah/papers";
import { cn } from "cn";
import { STEP_STATE_STYLE } from "@/components/umrah/umrah-utils";
import { GoLink } from "@/components/shell/GoLink";
import { CustomerTypeBadge, passportState } from "./customer-utils";

/** Read-only customer card: identity, trips, money, family, contact, health, notes, files. */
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
  const familyText = useTranslations("customers.family");
  const common = useTranslations("common");
  const labels = useTranslations("labels");
  const roomLabel = useRoomLabel();
  const money = useMoney();
  const notes = useNotes();
  const stored = useStoredLabels();
  const { data: everyone = [], error: familyError } = useCustomerSummary();
  const family = familyMembersOf(customer, everyone);
  // Voided entries and cheques that are pending or bounced are listed, not counted.
  const totalOf = (type: TransactionType) =>
    customer.financeTransactions.filter((t) => t.type === type && t.status === "confirmed").reduce((sum, t) => sum + t.amount, 0);
  const income = totalOf("income");
  const passport = passportState(customer.passportExpiry);
  const refunds = totalOf("expense");
  const whatsapp = whatsappUrl(customer.whatsapp || customer.phone);
  const { meningitisDate, passportExpected } = customer;
  const vaccineUntil = meningitisDate && vaccineEnd(meningitisDate, customer.meningitisType);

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
        {customer.tags.includes(BLACKLIST_TAG) && (
          <div role="alert" className="mb-6 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4">
            <ShieldAlert className="mt-0.5 shrink-0 text-red-600" size={24} aria-hidden />
            <div>
              <p className="text-sm font-bold text-red-900">{t("blocked")}</p>
              <p className="mt-1 text-xs text-red-700">{t("blockedHelp")}</p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          <div className="space-y-6 md:col-span-2">
            <Section icon={<Briefcase className="text-gray-500" />} title={t("identity")}>
              <div className="grid grid-cols-2 gap-x-4 gap-y-6 md:grid-cols-3">
                <Item label={t("passport")} copy={customer.passport} mono ltr>
                  {customer.passport}
                </Item>
                <Item label={t("issued")}>
                  <Day date={customer.passportIssue} />
                </Item>
                <Item label={t("expires")} tone={passport === "expired" ? "danger" : passport === "soon" ? "warning" : undefined}>
                  <Day date={customer.passportExpiry} />
                </Item>
                <Item label={t("nin")} copy={customer.nin} mono ltr>
                  {customer.nin}
                </Item>
                <Item label={t("birth")}>
                  <Day date={customer.dateOfBirth} />
                </Item>
                <Item label={t("nationality")}>{stored.nationality(customer.nationality)}</Item>
                {(customer.fatherName || customer.fatherNameLatin) && (
                  <Item label={t("father")}>{bothNames(customer.fatherName, customer.fatherNameLatin)}</Item>
                )}
                {(customer.grandfatherName || customer.grandfatherNameLatin) && (
                  <Item label={t("grandfather")}>{bothNames(customer.grandfatherName, customer.grandfatherNameLatin)}</Item>
                )}
                {customer.profession && <Item label={t("profession")}>{customer.profession}</Item>}
              </div>
              {customer.passportRenewing && (
                <p className="mt-4 rounded-lg border border-orange-200 bg-orange-50 p-3 text-sm text-orange-800">
                  {passportExpected ? t("renewingBy", { date: isolatedDay(passportExpected) }) : t("renewing")}
                </p>
              )}
            </Section>

            <Section icon={<History className="text-blue-500" />} title={t("trips")}>
              {customer.pilgrims.length === 0 ? (
                <Empty icon={<PlaneTakeoff />}>{t("noTrips")}</Empty>
              ) : (
                <ul className="space-y-3">
                  {customer.pilgrims.map((trip) => (
                    <li key={trip.id} className="flex items-center justify-between rounded-xl border border-gray-100 bg-gray-50 p-3">
                      <div>
                        <GoLink onHere={onClose} href={`/hajj-umrah/${trip.package.id}`} className="text-sm font-bold text-gray-800 hover:underline">
                          {trip.package.name}
                        </GoLink>
                        <p className="mt-0.5 text-xs text-gray-500">
                          {t.rich("trip", {
                            date: dayFirst(trip.package.departure ?? "—"),
                            room: roomLabel(trip),
                            d: (chunks) => (
                              <bdi dir="ltr" className="whitespace-nowrap">
                                {chunks}
                              </bdi>
                            ),
                          })}
                        </p>
                      </div>
                      {trip.visa && (
                        <span className={cn("rounded-full border px-3 py-1 text-xs font-bold", STEP_STATE_STYLE[trip.visa])}>
                          {t("visa", { status: labels(`stepState.${trip.visa}`) })}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {customer.umrahBookings.length > 0 && (
                <div className="mt-4 border-t border-gray-100 pt-4">
                  <h4 className="mb-2 text-xs font-bold text-gray-500">{t("paysFor")}</h4>
                  <ul className="space-y-2">
                    {customer.umrahBookings.map((booking) => (
                      <li key={booking.id} className="flex items-center justify-between gap-3 text-sm">
                        <GoLink onHere={onClose} href={`/hajj-umrah/${booking.package.id}`} className="hover:underline">
                          <span dir="ltr" className="font-mono font-bold">
                            {booking.reference}
                          </span>{" "}
                          {booking.package.name} {t("places", { count: booking.places })}
                        </GoLink>
                        {booking.refundDue > 0 ? (
                          <span className="font-bold text-orange-700">{t("toGiveBack", { amount: money(booking.refundDue) })}</span>
                        ) : (
                          <span className={booking.remaining > 0 ? "font-bold text-gray-700" : "text-green-700"}>
                            {booking.remaining > 0 ? t("due", { amount: money(booking.remaining) }) : t("settled")}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </Section>

            <Section icon={<CreditCard className="text-green-500" />} title={t("money")}>
              {customer.financeTransactions.length === 0 ? (
                <Empty icon={<CreditCard />}>{t("noMoney")}</Empty>
              ) : (
                <>
                  <div className="mb-4 grid grid-cols-[repeat(auto-fit,minmax(7.5rem,1fr))] gap-3 text-center">
                    <Amount label={t("income")} value={money(income)} tone="border-green-100 bg-green-50 text-green-900" />
                    <Amount label={t("refunds")} value={money(refunds)} tone="border-gray-200 bg-gray-50 text-gray-900" />
                    <Amount label={t("net")} value={money(income - refunds)} tone="border-blue-100 bg-blue-50 text-blue-900" />
                  </div>
                  <ul className="space-y-2">
                    {customer.financeTransactions.map((trx) => (
                      <li key={trx.id} className="flex items-center justify-between rounded-lg border border-gray-100 bg-gray-50 p-3">
                        <div>
                          <p className="text-sm font-bold text-gray-900">
                            {labels(`transactionCategory.${trx.category}`)}{" "}
                            {notes(trx) && <span className="text-xs font-normal text-gray-500">({notes(trx)})</span>}
                          </p>
                          <p className="mt-0.5 text-xs text-gray-500">
                            {[isolatedDay(trx.date), labels(`paymentMethod.${trx.method}`), trx.ref && isolated(trx.ref)].filter(Boolean).join(" • ")}
                          </p>
                          {trx.status !== "confirmed" && (
                            <p className="mt-0.5 text-xs font-bold text-orange-700">{labels(`transactionStatus.${trx.status}`)}</p>
                          )}
                        </div>
                        <span
                          className={cn(
                            "rounded-full px-3 py-1 text-sm font-bold",
                            trx.type === "income" ? "bg-green-100 text-green-700" : "bg-gray-200 text-gray-900",
                            trx.status !== "confirmed" && "bg-gray-100 text-gray-500",
                            trx.status === "voided" && "line-through",
                          )}
                        >
                          {trx.type === "income" ? "+" : "−"}
                          {money(trx.amount)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </Section>

            <Section icon={<Users2 className="text-amber-500" />} title={t("family")}>
              {familyError && everyone.length === 0 ? (
                <ReadFailed error={familyError} />
              ) : family.length === 0 ? (
                <Empty icon={<Users2 />}>{familyText("empty")}</Empty>
              ) : (
                <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {family.map((member) => (
                    <li key={member.id} className="rounded-lg border border-gray-100 bg-gray-50 p-3">
                      <p className="text-sm font-bold text-gray-800">{member.name}</p>
                      <p className="text-xs text-gray-500">
                        {stored.relation(member.familyRelation)} • <span dir="ltr">{member.phone || common("noPhone")}</span>
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Section>
          </div>

          <div className="space-y-6">
            <Section icon={<Phone className="text-green-500" />} title={t("contact")}>
              <div className="space-y-4">
                <Item label={t("phone")} ltr mono>
                  {customer.phone}
                </Item>
                {whatsapp && (
                  <a
                    href={whatsapp}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-block text-xs font-bold text-green-700 hover:underline"
                  >
                    {t("whatsapp")}
                  </a>
                )}
                {customer.email && (
                  <Item label={t("email")} ltr>
                    {customer.email}
                  </Item>
                )}
                <Item label={t("address")}>{fullAddress(customer)}</Item>
                {(customer.contactName || customer.contactPhone) && (
                  <Item label={t("relative")}>
                    {customer.contactName} <bdi dir="ltr">{customer.contactPhone}</bdi>
                  </Item>
                )}
              </div>
            </Section>

            <Section icon={<Activity className="text-gray-500" />} title={t("health")}>
              <div className="space-y-4">
                <Item label={t("gender")}>{customer.gender ? labels(`gender.${customer.gender}`) : null}</Item>
                <Item label={t("blood")} ltr mono>
                  {customer.bloodType}
                </Item>
                {customer.gender === "female" && customer.mahramName && (
                  <Item label={customer.mahramRelation ? t("mahramWith", { relation: stored.relation(customer.mahramRelation) }) : t("mahram")}>
                    {customer.mahramName}
                  </Item>
                )}
                {vaccineUntil && (
                  <Item label={t("vaccine")} tone={vaccineUntil < businessToday() ? "danger" : undefined}>
                    <Day date={meningitisDate} />
                    <span className="block text-xs font-normal">{t("vaccineEnd", { date: isolatedDay(vaccineUntil) })}</span>
                  </Item>
                )}
                {customer.healthIssues && <Item label={t("healthNotes")}>{customer.healthIssues}</Item>}
                {customer.notes && <Item label={t("notes")}>{customer.notes}</Item>}
              </div>
            </Section>

            {customer.followUps && customer.followUps.length > 0 && (
              <Section icon={<Activity className="text-blue-500" />} title={t("followUps")}>
                <ul className="space-y-3">
                  {customer.followUps.slice(0, 3).map((note) => (
                    <li
                      key={note.id}
                      className={`flex gap-2 rounded-xl border p-3 ${note.isDone ? "border-gray-100 bg-gray-50" : "border-blue-100 bg-blue-50/50"}`}
                    >
                      <CheckCircle size={14} aria-hidden className={`mt-0.5 shrink-0 ${note.isDone ? "text-green-500" : "text-blue-400"}`} />
                      <div>
                        <p className={`text-xs ${note.isDone ? "text-gray-500 line-through" : "font-bold text-gray-800"}`}>{note.text}</p>
                        <p className="mt-1 text-xs text-gray-500">
                          <DayTime at={note.date} />
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
                {customer.followUps.length > 3 && (
                  <Button variant="link" size="sm" className="mt-2 w-full" onClick={onEdit}>
                    {t("allFollowUps", { count: customer.followUps.length })}
                  </Button>
                )}
              </Section>
            )}

            <Section icon={<FileText className="text-indigo-500" />} title={t("passportScan")}>
              {customer.passportFile ? (
                <Scan file={customer.passportFile} label={t("passportScan")} />
              ) : (
                <p className="py-2 text-center text-xs text-gray-500">{t("noScan")}</p>
              )}
            </Section>
            {customer.meningitisFile && (
              <Section icon={<Syringe className="text-indigo-500" />} title={t("vaccineScan")}>
                <Scan file={customer.meningitisFile} label={t("vaccineScan")} />
              </Section>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

/** The Arabic and the Latin name, whichever are known. */
const bothNames = (arabic: string | null, latin: string | null) =>
  [arabic, latin]
    .filter(Boolean)
    .map((name) => isolated(name!))
    .join(" · ");

/** A private document: its picture, its name and a button to open it. */
function Scan({ file, label }: { file: StoredFileSummary; label: string }) {
  const t = useTranslations("customers.profile");
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-gray-200 bg-gray-50 p-3">
      {!isPdf(file) && <SecureImage fileId={file.id} alt={label} className="h-auto w-full rounded-lg border border-gray-200 object-contain" />}
      <div className="flex items-center justify-between gap-2">
        <p dir="ltr" className="truncate text-xs text-gray-500">
          {file.originalName}
        </p>
        <Button variant="link" size="xs" onClick={() => openFile(file)}>
          {t("open")}
        </Button>
      </div>
    </div>
  );
}

function Section({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-gray-100 bg-card p-5 shadow-sm">
      <h3 className="mb-4 flex items-center gap-2 border-b border-gray-100 pb-3 text-sm font-bold text-gray-800 [&_svg]:size-4">
        {icon} {title}
      </h3>
      {children}
    </section>
  );
}

/** What is over in red, what soon will be in orange. */
const ITEM_TONE = { danger: "text-red-700", warning: "text-orange-700" };

function Item({
  label,
  children,
  copy,
  ltr = false,
  mono = false,
  tone,
}: {
  label: string;
  children: ReactNode;
  copy?: string | null;
  ltr?: boolean;
  mono?: boolean;
  tone?: keyof typeof ITEM_TONE;
}) {
  const t = useTranslations("customers.profile");
  const empty = children === null || children === undefined || children === "";
  return (
    <div>
      <p className={cn("mb-1 text-xs", tone ? ITEM_TONE[tone] : "text-gray-500")}>{label}</p>
      <div className="flex items-center gap-2">
        <p
          dir={ltr ? "ltr" : undefined}
          className={cn(
            "min-w-0 text-sm font-bold wrap-anywhere",
            tone ? ITEM_TONE[tone] : "text-gray-900",
            mono && "font-mono",
            ltr && "text-page-start",
          )}
        >
          {empty ? "—" : children}
        </p>
        {copy && (
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={t("copy", { label })}
            onClick={() => void copyText(copy).then((copied) => copied && toast.success(t("copied")))}
          >
            <Copy aria-hidden />
          </Button>
        )}
      </div>
    </div>
  );
}

function Amount({ label, value, tone }: { label: string; value: string; tone: string }) {
  return (
    <div className={`rounded-lg border p-3 ${tone}`}>
      <p className="mb-1 text-xs font-bold">{label}</p>
      <p className="text-sm font-bold">{value}</p>
    </div>
  );
}

function Empty({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <div className="py-6 text-center text-gray-500 [&_svg]:mx-auto [&_svg]:mb-2 [&_svg]:size-8 [&_svg]:opacity-30">
      {icon}
      <p className="text-sm">{children}</p>
    </div>
  );
}

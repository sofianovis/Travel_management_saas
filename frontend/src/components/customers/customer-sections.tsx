import type { ReactNode } from "react";
import { toast } from "sonner";
import { Activity, Briefcase, CheckCircle, Copy, FileText, History, Phone, PlaneTakeoff, ShieldAlert, Syringe, Users2 } from "lucide-react";
import { useTranslations } from "use-intl";
import { SecureImage } from "@/components/SecureImage";
import { Day, DayTime } from "@/components/data/Day";
import { PhoneLink } from "@/components/data/PhoneLink";
import { ReadFailed } from "@/components/data/ReadFailed";
import { GoLink } from "@/components/shell/GoLink";
import { Button } from "@/components/ui/button";
import { STEP_STATE_STYLE } from "@/components/umrah/umrah-utils";
import { useCustomerSummary } from "@/lib/api/queries";
import type { CustomerDetail } from "@/lib/api/types";
import { copyText } from "@/lib/clipboard";
import { familyMembersOf } from "@/lib/family";
import { isPdf, openFile, type StoredFileSummary } from "@/lib/files";
import { BLACKLIST_TAG } from "@/lib/forms/customer";
import { businessToday, dayFirst, isolated, isolatedDay, whatsappUrl } from "@/lib/format";
import { useRoomLabel } from "@/lib/i18n/use-room-label";
import { useStoredLabels } from "@/lib/i18n/use-stored-labels";
import { fullAddress } from "@/lib/umrah/contract";
import { vaccineEnd } from "@/lib/umrah/papers";
import { cn } from "cn";
import { passportState } from "./customer-utils";

/*
 * The parts of a customer's file, for their page (CustomerView) and for the
 * window shown where staff must not leave what they are doing
 * (CustomerProfileDialog). Money is only on the page.
 */

type FileProps = { customer: CustomerDetail };

/** On the blacklist: said first, before anything is sold to them. */
export function BlacklistNotice({ customer }: FileProps) {
  const t = useTranslations("customers.profile");
  if (!customer.tags.includes(BLACKLIST_TAG)) return null;
  return (
    <div role="alert" className="mb-6 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4">
      <ShieldAlert className="mt-0.5 shrink-0 text-red-600" size={24} aria-hidden />
      <div>
        <p className="text-sm font-bold text-red-900">{t("blocked")}</p>
        <p className="mt-1 text-xs text-red-700">{t("blockedHelp")}</p>
      </div>
    </div>
  );
}

export function IdentitySection({ customer }: FileProps) {
  const t = useTranslations("customers.profile");
  const stored = useStoredLabels();
  const passport = passportState(customer.passportExpiry);
  const { passportExpected } = customer;
  return (
    <Section icon={<Briefcase className="text-gray-500" />} title={t("identity")}>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(7.5rem,1fr))] gap-x-4 gap-y-6">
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
  );
}

/** The Umrah trips they travel on, whoever pays. `onHere`: the trip pressed is the page behind the window. */
export function TripsSection({ customer, onHere }: FileProps & { onHere?: () => void }) {
  const t = useTranslations("customers.profile");
  const labels = useTranslations("labels");
  const roomLabel = useRoomLabel();
  return (
    <Section icon={<History className="text-blue-500" />} title={t("trips")}>
      {customer.pilgrims.length === 0 ? (
        <Empty icon={<PlaneTakeoff />}>{t("noTrips")}</Empty>
      ) : (
        <ul className="space-y-3">
          {customer.pilgrims.map((trip) => (
            <li key={trip.id} className="flex items-center justify-between rounded-xl border border-gray-100 bg-gray-50 p-3">
              <div>
                <GoLink
                  onHere={onHere}
                  keepFilters
                  href={`/hajj-umrah/${trip.package.id}`}
                  className="text-sm font-bold text-gray-800 hover:underline"
                >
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
    </Section>
  );
}

/** Their relatives, each with a link to their own page. */
export function FamilySection({ customer }: FileProps) {
  const t = useTranslations("customers.profile");
  const familyText = useTranslations("customers.family");
  const common = useTranslations("common");
  const stored = useStoredLabels();
  const { data: everyone = [], error } = useCustomerSummary();
  const family = familyMembersOf(customer, everyone);
  return (
    <Section icon={<Users2 className="text-amber-500" />} title={t("family")}>
      {error && everyone.length === 0 ? (
        <ReadFailed error={error} />
      ) : family.length === 0 ? (
        <Empty icon={<Users2 />}>{familyText("empty")}</Empty>
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fit,minmax(11rem,1fr))] gap-3">
          {family.map((member) => (
            <li key={member.id} className="rounded-lg border border-gray-100 bg-gray-50 p-3">
              <GoLink href={`/customers/${member.id}`} className="text-sm font-bold text-gray-800 hover:underline">
                {member.name}
              </GoLink>
              <p className="text-xs text-gray-500">
                {stored.relation(member.familyRelation)} • <span dir="ltr">{member.phone || common("noPhone")}</span>
              </p>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

export function ContactSection({ customer }: FileProps) {
  const t = useTranslations("customers.profile");
  const whatsapp = whatsappUrl(customer.whatsapp || customer.phone);
  return (
    <Section icon={<Phone className="text-green-500" />} title={t("contact")}>
      <div className="space-y-4">
        <Item label={t("phone")} ltr mono>
          {customer.phone && <PhoneLink phone={customer.phone} name={customer.name} className="text-sm text-gray-900" />}
        </Item>
        {whatsapp && (
          <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="inline-block text-xs font-bold text-green-700 hover:underline">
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
  );
}

export function HealthSection({ customer }: FileProps) {
  const t = useTranslations("customers.profile");
  const labels = useTranslations("labels");
  const stored = useStoredLabels();
  const { meningitisDate } = customer;
  const vaccineUntil = meningitisDate && vaccineEnd(meningitisDate, customer.meningitisType);
  return (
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
      </div>
    </Section>
  );
}

/** What was written about them: the notes to follow up, and the general one. `most`: only the latest; `action`: a button at the bottom. */
export function NotesSection({ customer, most, action }: FileProps & { most?: number; action?: ReactNode }) {
  const t = useTranslations("customers.profile");
  const followUps = customer.followUps ?? [];
  return (
    <Section icon={<Activity className="text-blue-500" />} title={t("followUps")}>
      {followUps.length === 0 && !customer.notes && <p className="py-2 text-center text-xs text-gray-500">{t("noNotes")}</p>}
      {followUps.length > 0 && (
        <ul className="space-y-3">
          {followUps.slice(0, most).map((note) => (
            <li
              key={note.id}
              className={cn("flex gap-2 rounded-xl border p-3", note.isDone ? "border-gray-100 bg-gray-50" : "border-blue-100 bg-blue-50/50")}
            >
              <CheckCircle size={14} aria-hidden className={cn("mt-0.5 shrink-0", note.isDone ? "text-green-500" : "text-blue-400")} />
              <div>
                <p className={cn("text-xs wrap-anywhere", note.isDone ? "text-gray-500 line-through" : "font-bold text-gray-800")}>{note.text}</p>
                <p className="mt-1 text-xs text-gray-500">
                  <DayTime at={note.date} />
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
      {customer.notes && (
        <div className={cn(followUps.length > 0 && "mt-4")}>
          <Item label={t("notes")}>{customer.notes}</Item>
        </div>
      )}
      {action}
    </Section>
  );
}

export function ScansSection({ customer }: FileProps) {
  const t = useTranslations("customers.profile");
  return (
    <>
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

export function Section({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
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

export function Item({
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

export function Empty({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <div className="py-6 text-center text-gray-500 [&_svg]:mx-auto [&_svg]:mb-2 [&_svg]:size-8 [&_svg]:opacity-30">
      {icon}
      <p className="text-sm">{children}</p>
    </div>
  );
}

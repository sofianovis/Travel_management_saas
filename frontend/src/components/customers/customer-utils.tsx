import { Briefcase, Crown, User } from "lucide-react";
import { useTranslations } from "use-intl";
import { Badge } from "@/components/ui/badge";
import type { Customer, CustomerType } from "@/lib/api/types";
import type { CustomerListParams } from "@/lib/api/queries";
import { exportPagedCsv, type CsvColumn } from "@/lib/csv";
import { daysUntil } from "@/lib/format";
import { tr } from "@/lib/i18n/browser";
import { isAlgerian } from "@/lib/nationality";
import { cn } from "cn";

/** "expired" / "soon" (within 180 days) / null, for colouring the passport expiry. Its last day still counts. */
export function passportState(expiry: string | null): "expired" | "soon" | null {
  if (!expiry) return null;
  const days = daysUntil(expiry);
  if (days < 0) return "expired";
  return days <= 180 ? "soon" : null;
}

const TYPE_STYLE: Record<CustomerType, { icon: typeof User; className: string }> = {
  Regular: { icon: User, className: "border-gray-200 bg-gray-50 text-gray-700" },
  VIP: { icon: Crown, className: "border-amber-200 bg-amber-50 text-amber-700" },
  Corporate: { icon: Briefcase, className: "border-blue-200 bg-blue-50 text-blue-700" },
};

/** The customer type as a coloured badge with its name. */
export function CustomerTypeBadge({ type, className }: { type: CustomerType; className?: string }) {
  const t = useTranslations("labels");
  const { icon: Icon, className: style } = TYPE_STYLE[type];
  return (
    <Badge variant="outline" className={cn("gap-1.5 font-bold", style, className)}>
      <Icon aria-hidden className="size-3.5" />
      {t(`customerType.${type}`)}
    </Badge>
  );
}

/** The customer type as an icon alone, its name read out. */
export function CustomerTypeIcon({ type }: { type: CustomerType }) {
  const name = useTranslations("labels")(`customerType.${type}`);
  const { icon: Icon } = TYPE_STYLE[type];
  return (
    <>
      <Icon aria-hidden className="size-4" />
      <span className="sr-only">{name}</span>
    </>
  );
}

/** Built at each export, in the language of the page. */
const csvColumns = (): CsvColumn<Customer>[] => [
  [tr("customers.csv.firstName"), (c) => c.firstName ?? c.name],
  [tr("customers.csv.lastName"), (c) => c.lastName],
  [tr("customers.csv.firstNameLatin"), (c) => c.firstNameLatin ?? c.nameLatin],
  [tr("customers.csv.lastNameLatin"), (c) => c.lastNameLatin],
  [tr("customers.csv.fatherName"), (c) => c.fatherName],
  [tr("customers.csv.fatherNameLatin"), (c) => c.fatherNameLatin],
  [tr("customers.csv.grandfatherName"), (c) => c.grandfatherName],
  [tr("customers.csv.grandfatherNameLatin"), (c) => c.grandfatherNameLatin],
  [tr("customers.table.type"), (c) => tr(`labels.customerType.${c.type}`)],
  [tr("customers.csv.passport"), (c) => c.passport],
  [tr("customers.csv.passportExpiry"), (c) => c.passportExpiry],
  [tr("customers.csv.nin"), (c) => c.nin],
  [tr("customers.csv.phone"), (c) => c.phone],
  [tr("customers.csv.email"), (c) => c.email],
  [tr("customers.csv.commune"), (c) => c.commune],
  [tr("customers.csv.profession"), (c) => c.profession],
  [tr("customers.csv.birth"), (c) => c.dateOfBirth],
  [tr("customers.csv.nationality"), (c) => (isAlgerian(c.nationality) ? tr("labels.nationality.algerian") : c.nationality)],
  [tr("customers.csv.blood"), (c) => c.bloodType],
  [tr("customers.csv.vaccine"), (c) => c.meningitisDate],
  [tr("customers.csv.health"), (c) => c.healthIssues],
];

/** Downloads the customers matching the current search and type as CSV. */
export const exportCustomersCsv = (filters: Omit<CustomerListParams, "page">) =>
  exportPagedCsv("/customers", { ...filters }, csvColumns(), "customers");

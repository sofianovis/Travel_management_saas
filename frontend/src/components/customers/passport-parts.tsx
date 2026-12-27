import { BadgeCheck, Eye, PencilLine } from "lucide-react";
import { useTranslations } from "use-intl";
import { cn } from "cn";
import { SecureImage } from "@/components/SecureImage";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { PassportField, PassportTrust } from "@/lib/api/types";
import { openFile, type StoredFileSummary } from "@/lib/files";
import { dayFirst } from "@/lib/format";

/** What the customer form and the import of many photos show of a passport that was read. */

const TRUST = {
  verified: { icon: BadgeCheck, className: "bg-green-100 text-green-800" },
  compare: { icon: Eye, className: "bg-blue-100 text-blue-800" },
  doubtful: { icon: PencilLine, className: "bg-amber-100 text-amber-900" },
} as const satisfies Record<PassportTrust, unknown>;

/** How sure the reading of a value is. */
export function TrustBadge({ trust }: { trust: PassportTrust }) {
  const t = useTranslations("customers.reader.trust");
  const { icon: Icon, className } = TRUST[trust];
  return (
    <Badge className={className}>
      <Icon aria-hidden /> {t(trust)}
    </Badge>
  );
}

/** A value of the passport as people read it: the gender in words, the dates as day/month/year. */
export function useReadText() {
  const labels = useTranslations("labels");
  return (field: PassportField, value: string) => {
    if (field === "gender" && (value === "male" || value === "female")) return labels(`gender.${value}`);
    return field === "dateOfBirth" || field === "passportExpiry" ? dayFirst(value) : value;
  };
}

/** Degrees clockwise -> classes that turn the photo inside its box. */
const UPRIGHT: Record<number, string> = {
  0: "size-full",
  90: "h-[100cqw] w-[100cqh] rotate-90",
  180: "size-full rotate-180",
  270: "h-[100cqw] w-[100cqh] -rotate-90",
};

/** The photo, upright so that the names can be compared, and a button that opens it full size. */
export function PassportPhoto({ photo, turn, className }: { photo: StoredFileSummary; turn: number; className?: string }) {
  const t = useTranslations("customers.reader");
  return (
    <div>
      {/* On its side, the picture takes the box's height as its width. */}
      <div
        className={cn("flex items-center justify-center overflow-hidden rounded-lg border border-gray-200 bg-white [container-type:size]", className)}
      >
        <SecureImage fileId={photo.id} alt={t("photo")} className={cn("shrink-0 object-contain", UPRIGHT[turn] ?? UPRIGHT[0])} />
      </div>
      <Button type="button" variant="link" size="xs" className="mt-1" onClick={() => void openFile(photo)}>
        {t("open")}
      </Button>
    </div>
  );
}

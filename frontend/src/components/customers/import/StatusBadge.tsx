import { Check, CircleAlert, CircleCheckBig, Copy, Eye, Loader2, Minus, PencilLine, UserCheck, UserSearch } from "lucide-react";
import { useTranslations } from "use-intl";
import { cn } from "cn";
import { Badge } from "@/components/ui/badge";
import type { LineStatus } from "@/lib/import/review";

const STYLE: Record<LineStatus, { icon: typeof Check; className: string }> = {
  reading: { icon: Loader2, className: "bg-gray-100 text-gray-700" },
  checking: { icon: Loader2, className: "bg-gray-100 text-gray-700" },
  failed: { icon: CircleAlert, className: "bg-red-100 text-red-800" },
  fix: { icon: PencilLine, className: "bg-amber-100 text-amber-900" },
  similar: { icon: UserSearch, className: "bg-amber-100 text-amber-900" },
  compare: { icon: Eye, className: "bg-blue-100 text-blue-800" },
  ready: { icon: Check, className: "bg-green-100 text-green-800" },
  saved: { icon: CircleCheckBig, className: "bg-green-700 text-white" },
  known: { icon: UserCheck, className: "bg-gray-200 text-gray-800" },
  repeated: { icon: Copy, className: "bg-gray-200 text-gray-800" },
  skipped: { icon: Minus, className: "bg-gray-200 text-gray-800" },
};

/** Where a line stands, in a word and a colour. */
export function StatusBadge({ status }: { status: LineStatus }) {
  const t = useTranslations("imports.status");
  const { icon: Icon, className } = STYLE[status];
  return (
    <Badge className={className}>
      <Icon aria-hidden className={cn(Icon === Loader2 && "animate-spin")} /> {t(status)}
    </Badge>
  );
}

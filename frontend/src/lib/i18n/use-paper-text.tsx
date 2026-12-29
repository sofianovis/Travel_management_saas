import type { ReactNode } from "react";
import { useTranslations } from "use-intl";
import type { Pilgrim } from "@/lib/api/types";
import { dayFirst } from "@/lib/format";
import type { Unsuitable } from "@/lib/umrah/documents";
import { vaccineYears } from "@/lib/umrah/papers";

/** Why a paper does not suit the trip, in words: under the passport on the list, and in the pilgrim's file. */
export function usePaperText(): (reason: Unsuitable, pilgrim: Pilgrim) => ReactNode {
  const t = useTranslations("umrah.manifest.papers");
  return function paperText(reason, pilgrim) {
    return t.rich(reason, {
      date: dayFirst(pilgrim.passportExpected ?? ""),
      years: vaccineYears(pilgrim.meningitisType),
      d: (chunks: ReactNode) => (
        <bdi dir="ltr" className="whitespace-nowrap">
          {chunks}
        </bdi>
      ),
    });
  };
}

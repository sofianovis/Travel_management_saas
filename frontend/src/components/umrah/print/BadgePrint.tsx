import { useState } from "react";
import { useTranslations } from "use-intl";
import { PrintSheet } from "@/components/data/PrintSheet";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { Pilgrim } from "@/lib/api/types";
import { showsPhoto } from "@/lib/umrah/badges";
import { BadgeSheet, type BadgeOptions } from "./BadgeSheet";
import type { SheetProps } from "./parts";
import { usePhotos } from "./use-photos";

/**
 * Prints badges, once their photos are read: a browser opens the print window
 * only just after a click, so nothing may be left to wait for by then.
 */
export function BadgePrint({
  people,
  options,
  ready,
  onDone,
  ...sheet
}: SheetProps & { people: readonly Pilgrim[]; options: BadgeOptions; ready: boolean; onDone: () => void }) {
  const t = useTranslations("umrah.printing");
  const common = useTranslations("common");
  const pictures = usePhotos(people.filter((p) => showsPhoto(p, options.photos)));

  /** Staff were told that photos are missing, and print all the same. */
  const [anyway, setAnyway] = useState(false);
  const failed = pictures.ready ? pictures.total - pictures.photos.size : 0;

  if (!pictures.ready || !ready || (failed > 0 && !anyway))
    return (
      <Dialog open onOpenChange={(open) => !open && onDone()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("preparing")}</DialogTitle>
            <DialogDescription role="status">
              {failed > 0 ? t("photosFailed", { count: failed }) : t("photosRead", { count: pictures.count, total: pictures.total })}
            </DialogDescription>
          </DialogHeader>
          <progress value={pictures.count} max={pictures.total || 1} aria-label={t("preparing")} className="h-2 w-full accent-primary" />
          <DialogFooter>
            <Button variant="outline" onClick={onDone}>
              {common("cancel")}
            </Button>
            {failed > 0 && <Button onClick={() => setAnyway(true)}>{t("printAnyway")}</Button>}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  return (
    <PrintSheet title={(tr) => tr("print.umrah.badge.fileName", { name: sheet.pkg.name })} output="sheets" ready onDone={onDone}>
      <BadgeSheet people={people} {...options} {...sheet} pictures={pictures.photos} />
    </PrintSheet>
  );
}

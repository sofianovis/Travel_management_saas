"use client";

import { Section } from "@/components/data/Section";
import { CardCell, CardRow, CardTable, CardTableBody, CardTableHeader, CardTableStatus } from "@/components/data/CardTable";
import { useState } from "react";
import { useTranslations } from "use-intl";
import { DoorClosed, DoorOpen, Edit2, Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TableHead } from "@/components/ui/table";
import { api } from "@/lib/api/client";
import { useApiAction, useBranches } from "@/lib/api/queries";
import type { BranchRow } from "@/lib/api/types";
import { cn } from "cn";
import { BranchEndDialog, BranchFormDialog } from "./BranchDialogs";
import { TEAM_KEYS } from "./settings-utils";

type OpenDialog = { kind: "form"; branch: BranchRow | null } | { kind: "end"; branch: BranchRow };

/** The agency's branches: add, edit, close (or delete one never used) and reopen. */
export function BranchesPanel() {
  const t = useTranslations("settings.branches");
  const common = useTranslations("common");
  const { data: branches, isPending } = useBranches();
  const run = useApiAction();
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const close = () => setDialog(null);

  const reopen = (branch: BranchRow) =>
    run(() => api.post(`/settings/branches/${branch.id}/reopen`), { success: t("reopened", { name: branch.name }), invalidate: TEAM_KEYS });

  return (
    <Section
      title={t("title")}
      description={t("description")}
      action={
        <Button onClick={() => setDialog({ kind: "form", branch: null })}>
          <Plus aria-hidden /> {t("add")}
        </Button>
      }
    >
      <CardTable>
        <CardTableHeader>
          <TableHead className="ps-6">{t("branch")}</TableHead>
          <TableHead>{t("address")}</TableHead>
          <TableHead>{t("phone")}</TableHead>
          <TableHead>{t("staff")}</TableHead>
          <TableHead className="text-center">{t("actions")}</TableHead>
        </CardTableHeader>
        <CardTableBody>
          {isPending && <CardTableStatus loading columns={5} rows={1} empty={null} />}
          {branches?.map((branch) => (
            <CardRow key={branch.id} className={cn(branch.closedAt && "text-muted-foreground")}>
              <CardCell layout="title" className="ps-6 font-bold">
                <span className="flex items-center gap-2">
                  {branch.name}
                  {branch.isMain && <Badge>{t("main")}</Badge>}
                  {branch.closedAt && <Badge variant="secondary">{t("closed")}</Badge>}
                </span>
              </CardCell>
              <CardCell label={t("address")}>{branch.address ?? "—"}</CardCell>
              <CardCell label={t("phone")}>
                <bdi dir="ltr">{branch.phone ?? "—"}</bdi>
              </CardCell>
              <CardCell label={t("staff")}>{branch.activeStaff}</CardCell>
              <CardCell layout="actions">
                <div className="flex justify-center gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={t("edit", { name: branch.name })}
                    title={common("edit")}
                    onClick={() => setDialog({ kind: "form", branch })}
                  >
                    <Edit2 aria-hidden />
                  </Button>
                  {branch.closedAt ? (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={t("reopenLabel", { name: branch.name })}
                      title={t("reopen")}
                      onClick={() => void reopen(branch)}
                    >
                      <DoorOpen aria-hidden />
                    </Button>
                  ) : (
                    !branch.isMain && (
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={t(branch.inUse ? "closeLabel" : "deleteLabel", { name: branch.name })}
                        title={branch.inUse ? t("close") : common("delete")}
                        onClick={() => setDialog({ kind: "end", branch })}
                      >
                        {branch.inUse ? <DoorClosed aria-hidden /> : <Trash2 aria-hidden />}
                      </Button>
                    )
                  )}
                </div>
              </CardCell>
            </CardRow>
          ))}
        </CardTableBody>
      </CardTable>

      <BranchFormDialog open={dialog?.kind === "form"} branch={dialog?.kind === "form" ? dialog.branch : null} onClose={close} />
      <BranchEndDialog branch={dialog?.kind === "end" ? dialog.branch : null} onClose={close} />
    </Section>
  );
}

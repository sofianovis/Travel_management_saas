"use client";

import { useState } from "react";
import { DoorClosed, DoorOpen, Edit2, Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api } from "@/lib/api/client";
import { useApiAction, useBranches } from "@/lib/api/queries";
import type { BranchRow } from "@/lib/api/types";
import { cn } from "cn";
import { BranchEndDialog, BranchFormDialog } from "./BranchDialogs";
import { Section, TEAM_KEYS } from "./settings-utils";

type OpenDialog = { kind: "form"; branch: BranchRow | null } | { kind: "end"; branch: BranchRow };

/** The agency's branches: add, edit, close (or delete one never used) and reopen. */
export function BranchesPanel() {
  const { data: branches, isPending } = useBranches();
  const run = useApiAction();
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const close = () => setDialog(null);

  const reopen = (branch: BranchRow) =>
    run(() => api.post(`/settings/branches/${branch.id}/reopen`), { success: `أُعيد فتح الفرع «${branch.name}»`, invalidate: TEAM_KEYS });

  return (
    <Section
      title="فروع الوكالة"
      description="الفرع الذي فيه سجلات يُغلق ولا يُحذف، فتبقى حجوزاته وحركاته باسمه."
      action={
        <Button onClick={() => setDialog({ kind: "form", branch: null })}>
          <Plus aria-hidden /> إضافة فرع
        </Button>
      }
    >
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="text-xs text-muted-foreground">
              <TableHead className="ps-6">الفرع</TableHead>
              <TableHead>العنوان</TableHead>
              <TableHead>الهاتف</TableHead>
              <TableHead>الموظفون</TableHead>
              <TableHead className="text-center">الإجراءات</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isPending && (
              <TableRow>
                <TableCell colSpan={5} className="px-6">
                  <Skeleton className="h-10 w-full" />
                </TableCell>
              </TableRow>
            )}
            {branches?.map((branch) => (
              <TableRow key={branch.id} className={cn(branch.closedAt && "text-muted-foreground")}>
                <TableCell className="ps-6 font-bold">
                  <span className="flex items-center gap-2">
                    {branch.name}
                    {branch.isMain && <Badge>رئيسي</Badge>}
                    {branch.closedAt && <Badge variant="secondary">مغلق</Badge>}
                  </span>
                </TableCell>
                <TableCell>{branch.address ?? "—"}</TableCell>
                <TableCell>
                  <bdi dir="ltr">{branch.phone ?? "—"}</bdi>
                </TableCell>
                <TableCell>{branch.activeStaff}</TableCell>
                <TableCell>
                  <div className="flex justify-center gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`تعديل ${branch.name}`}
                      title="تعديل"
                      onClick={() => setDialog({ kind: "form", branch })}
                    >
                      <Edit2 aria-hidden />
                    </Button>
                    {branch.closedAt ? (
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`إعادة فتح ${branch.name}`}
                        title="إعادة فتح"
                        onClick={() => void reopen(branch)}
                      >
                        <DoorOpen aria-hidden />
                      </Button>
                    ) : (
                      !branch.isMain && (
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`${branch.inUse ? "إغلاق" : "حذف"} ${branch.name}`}
                          title={branch.inUse ? "إغلاق" : "حذف"}
                          onClick={() => setDialog({ kind: "end", branch })}
                        >
                          {branch.inUse ? <DoorClosed aria-hidden /> : <Trash2 aria-hidden />}
                        </Button>
                      )
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <BranchFormDialog open={dialog?.kind === "form"} branch={dialog?.kind === "form" ? dialog.branch : null} onClose={close} />
      <BranchEndDialog branch={dialog?.kind === "end" ? dialog.branch : null} onClose={close} />
    </Section>
  );
}

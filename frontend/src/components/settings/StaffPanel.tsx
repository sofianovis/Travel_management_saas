"use client";

import { useState, type ReactNode } from "react";
import { Edit2, UserCheck, UserPlus, UserX } from "lucide-react";
import { useSessionUser } from "@/components/shell/SessionContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { isAgencyAdmin, useBranches, useStaff } from "@/lib/api/queries";
import type { StaffUser } from "@/lib/api/types";
import { ROLE_LABELS } from "@/lib/session";
import { Section } from "./settings-utils";
import { DeactivateDialog, ReactivateDialog, StaffFormDialog } from "./StaffDialogs";

type OpenDialog = { kind: "create" } | { kind: "edit" | "deactivate" | "reactivate"; user: StaffUser };

/** Staff accounts: add, edit, deactivate, and bring former staff back. */
export function StaffPanel() {
  const me = useSessionUser();
  const { data: staff, isPending } = useStaff();
  useBranches(); // loaded by the time a dialog offers them
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const close = () => setDialog(null);
  const userFor = (kind: "edit" | "deactivate" | "reactivate") => (dialog?.kind === kind ? dialog.user : null);

  const active = staff?.filter((user) => user.isActive) ?? [];
  const former = staff?.filter((user) => !user.isActive) ?? [];
  // Only a platform admin may change a platform admin's account.
  const manageable = (user: StaffUser) => user.role !== "superadmin" || me.role === "superadmin";

  const activeActions = (user: StaffUser) =>
    manageable(user) && (
      <>
        <Button variant="ghost" size="icon" aria-label={`تعديل ${user.name}`} title="تعديل" onClick={() => setDialog({ kind: "edit", user })}>
          <Edit2 aria-hidden />
        </Button>
        {user.id !== me.id && (
          <Button
            variant="ghost"
            size="icon"
            aria-label={`تعطيل حساب ${user.name}`}
            title="تعطيل الحساب"
            onClick={() => setDialog({ kind: "deactivate", user })}
          >
            <UserX aria-hidden />
          </Button>
        )}
      </>
    );

  const formerActions = (user: StaffUser) =>
    manageable(user) && (
      <Button variant="outline" size="sm" onClick={() => setDialog({ kind: "reactivate", user })}>
        <UserCheck aria-hidden /> إعادة التفعيل
      </Button>
    );

  return (
    <div className="space-y-5">
      <Section
        title="الموظفون"
        description="المدير يرى كل الفروع ويدير الإعدادات. مدير الفرع والموظف يعملان في فرعهما فقط."
        action={
          <Button onClick={() => setDialog({ kind: "create" })}>
            <UserPlus aria-hidden /> إضافة موظف
          </Button>
        }
      >
        <StaffTable users={active} loading={isPending} actions={activeActions} />
      </Section>

      {former.length > 0 && (
        <Section title="موظفون سابقون" description="لا يستطيعون الدخول، ويبقى ما سجلوه بأسمائهم.">
          <StaffTable users={former} actions={formerActions} />
        </Section>
      )}

      <StaffFormDialog open={dialog?.kind === "create" || dialog?.kind === "edit"} user={userFor("edit")} onClose={close} />
      <DeactivateDialog user={userFor("deactivate")} onClose={close} />
      <ReactivateDialog user={userFor("reactivate")} onClose={close} />
    </div>
  );
}

function StaffTable({ users, loading = false, actions }: { users: StaffUser[]; loading?: boolean; actions: (user: StaffUser) => ReactNode }) {
  const me = useSessionUser();
  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow className="text-xs text-muted-foreground">
            <TableHead className="ps-6">الموظف</TableHead>
            <TableHead>الفرع</TableHead>
            <TableHead>الصلاحية</TableHead>
            <TableHead className="text-center">الإجراءات</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {loading && (
            <TableRow>
              <TableCell colSpan={4} className="px-6">
                <Skeleton className="h-10 w-full" />
              </TableCell>
            </TableRow>
          )}
          {users.map((user) => (
            <TableRow key={user.id}>
              <TableCell className="ps-6">
                <p className="font-bold">
                  {user.name} {user.id === me.id && <span className="font-normal text-muted-foreground">(أنت)</span>}
                </p>
                <p className="text-xs text-muted-foreground">
                  <bdi dir="ltr">{user.email}</bdi>
                </p>
              </TableCell>
              <TableCell>{user.branch?.name ?? (isAgencyAdmin(user) ? "كل الفروع" : <span className="text-destructive">بدون فرع</span>)}</TableCell>
              <TableCell>
                <Badge variant={isAgencyAdmin(user) ? "default" : "secondary"}>{ROLE_LABELS[user.role]}</Badge>
              </TableCell>
              <TableCell>
                <div className="flex justify-center gap-1">{actions(user)}</div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

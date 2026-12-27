"use client";

import { Section } from "@/components/data/Section";
import { CardCell, CardRow, CardTable, CardTableBody, CardTableHeader, CardTableStatus } from "@/components/data/CardTable";
import { useState, type ReactNode } from "react";
import { useTranslations } from "use-intl";
import { Edit2, ShieldCheck, ShieldOff, UserCheck, UserPlus, UserX } from "lucide-react";
import { useSessionUser } from "@/components/shell/SessionContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TableHead } from "@/components/ui/table";
import { isAgencyAdmin, useBranches, useStaff } from "@/lib/api/queries";
import type { StaffUser } from "@/lib/api/types";
import { DeactivateDialog, ReactivateDialog, ResetTwoFactorDialog, StaffFormDialog } from "./StaffDialogs";

type OpenDialog = { kind: "create" } | { kind: "edit" | "deactivate" | "reactivate" | "twoFactor"; user: StaffUser };

/** Staff accounts: add, edit, deactivate, and bring former staff back. */
export function StaffPanel() {
  const t = useTranslations("settings.staff");
  const common = useTranslations("common");
  const me = useSessionUser();
  const { data: staff, isPending, isError } = useStaff();
  useBranches(); // loaded by the time a dialog offers them
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const close = () => setDialog(null);
  const userFor = (kind: "edit" | "deactivate" | "reactivate" | "twoFactor") => (dialog?.kind === kind ? dialog.user : null);

  const active = staff?.filter((user) => user.isActive) ?? [];
  const former = staff?.filter((user) => !user.isActive) ?? [];
  // Only a platform admin may change a platform admin's account.
  const manageable = (user: StaffUser) => user.role !== "superadmin" || me.role === "superadmin";

  const activeActions = (user: StaffUser) =>
    manageable(user) && (
      <>
        <Button
          variant="ghost"
          size="icon"
          aria-label={t("edit", { name: user.name })}
          title={common("edit")}
          onClick={() => setDialog({ kind: "edit", user })}
        >
          <Edit2 aria-hidden />
        </Button>
        {/* For a lost phone; one's own is turned off in My account. */}
        {user.twoFactorEnabledAt && user.id !== me.id && (
          <Button
            variant="ghost"
            size="icon"
            aria-label={t("resetTwoFactorLabel", { name: user.name })}
            title={t("resetTwoFactor")}
            onClick={() => setDialog({ kind: "twoFactor", user })}
          >
            <ShieldOff aria-hidden />
          </Button>
        )}
        {user.id !== me.id && (
          <Button
            variant="ghost"
            size="icon"
            aria-label={t("deactivateLabel", { name: user.name })}
            title={t("deactivate")}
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
        <UserCheck aria-hidden /> {t("reactivate")}
      </Button>
    );

  return (
    <div className="space-y-5">
      <Section
        title={t("title")}
        description={t("description")}
        action={
          <Button onClick={() => setDialog({ kind: "create" })}>
            <UserPlus aria-hidden /> {t("add")}
          </Button>
        }
      >
        <StaffTable users={active} loading={isPending} failed={isError && !staff} actions={activeActions} />
      </Section>

      {former.length > 0 && (
        <Section title={t("former")} description={t("formerHelp")}>
          <StaffTable users={former} actions={formerActions} />
        </Section>
      )}

      <StaffFormDialog open={dialog?.kind === "create" || dialog?.kind === "edit"} user={userFor("edit")} onClose={close} />
      <DeactivateDialog user={userFor("deactivate")} onClose={close} />
      <ReactivateDialog user={userFor("reactivate")} onClose={close} />
      <ResetTwoFactorDialog user={userFor("twoFactor")} onClose={close} />
    </div>
  );
}

function StaffTable({
  users,
  loading = false,
  failed = false,
  actions,
}: {
  users: StaffUser[];
  loading?: boolean;
  failed?: boolean;
  actions: (user: StaffUser) => ReactNode;
}) {
  const t = useTranslations("settings.staff");
  const labels = useTranslations("labels");
  const me = useSessionUser();
  return (
    <CardTable>
      <CardTableHeader>
        <TableHead className="ps-6">{t("person")}</TableHead>
        <TableHead>{t("branch")}</TableHead>
        <TableHead>{t("role")}</TableHead>
        <TableHead className="text-center">{t("actions")}</TableHead>
      </CardTableHeader>
      <CardTableBody>
        {(loading || failed) && <CardTableStatus loading={loading} failed={failed} columns={4} rows={1} empty={null} />}
        {users.map((user) => (
          <CardRow key={user.id}>
            <CardCell layout="title" className="ps-6">
              <p className="font-bold">
                {user.name} {user.id === me.id && <span className="font-normal text-muted-foreground">{t("you")}</span>}
              </p>
              <p className="text-xs text-muted-foreground">
                <bdi dir="ltr">{user.email}</bdi>
              </p>
            </CardCell>
            <CardCell label={t("branch")}>
              {user.branch?.name ?? (isAgencyAdmin(user) ? t("allBranches") : <span className="text-destructive">{t("noBranch")}</span>)}
            </CardCell>
            <CardCell label={t("role")}>
              <span className="inline-flex flex-wrap items-center gap-1">
                <Badge variant={isAgencyAdmin(user) ? "default" : "secondary"}>{labels(`role.${user.role}`)}</Badge>
                {user.customRights && <Badge variant="outline">{t("customRights")}</Badge>}
                {user.twoFactorEnabledAt && (
                  <Badge variant="outline" className="text-green-700">
                    <ShieldCheck aria-hidden /> {t("twoFactor")}
                  </Badge>
                )}
              </span>
            </CardCell>
            <CardCell layout="actions">
              <div className="flex justify-center gap-1">{actions(user)}</div>
            </CardCell>
          </CardRow>
        ))}
      </CardTableBody>
    </CardTable>
  );
}

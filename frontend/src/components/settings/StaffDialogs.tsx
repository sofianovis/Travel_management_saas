"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "use-intl";
import { Controller, useForm, useWatch, type Control } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { z } from "zod";
import { Latest } from "@/components/form/Latest";
import { SelectField } from "@/components/form/SelectField";
import { TextField } from "@/components/form/TextField";
import { useSessionUser } from "@/components/shell/SessionContext";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogCancel, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useTyped } from "@/components/ui/window-guard";
import { api } from "@/lib/api/client";
import { isAgencyAdmin, useApiAction, useBranches } from "@/lib/api/queries";
import type { Role, StaffUser } from "@/lib/api/types";
import { AGENCY_ASSIGNABLE_ROLES, RIGHTS } from "@/lib/api/values";
import { PASSWORD_MAX_LENGTH } from "@/lib/forms/rules";
import { staffSchema, toStaffRights, toStaffValues, type StaffFormValues } from "@/lib/forms/settings";
import { tr } from "@/lib/i18n/browser";
import { useOptions } from "@/lib/i18n/use-options";
import { RIGHT_MESSAGE_KEYS, roleRights } from "@/lib/rights";
import { editOf } from "@/lib/saving/edit";
import type { FieldNames, Save } from "@/lib/saving/save";
import { updateSessionUser } from "@/lib/session";
import { latestOf, TEAM_KEYS } from "./settings-utils";

/** Branches staff can work in: closed ones are left out. */
function useOpenBranches() {
  const { data = [] } = useBranches();
  return data.filter((branch) => !branch.closedAt);
}

/** Adds a staff account, or edits `user`. */
export function StaffFormDialog({ open, user, onClose }: { open: boolean; user: StaffUser | null; onClose: () => void }) {
  const t = useTranslations("settings.staff");
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
        {open && user && (
          <Latest key={user.id} title={t("editTitle", { name: user.name })} read={() => latestOf("/settings/users", user)}>
            {(latest) => <StaffForm user={latest} onDone={onClose} />}
          </Latest>
        )}
        {open && !user && <StaffForm key="new" user={null} onDone={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

/** The rights ticked are those of the role chosen. */
const TOGETHER = [["role", "rights", "refundLimit"]] as const;

function StaffForm({ user, onDone }: { user: StaffUser | null; onDone: () => void }) {
  const options = useOptions();
  const labels = useTranslations("labels");
  const me = useSessionUser();
  const t = useTranslations("settings.staff");
  const common = useTranslations("common");
  const run = useApiAction();
  const branches = useOpenBranches();
  const self = user?.id === me.id;
  // Nobody changes their own role, and a platform admin's role is not an agency's to give.
  const roleFixed = self || user?.role === "superadmin";
  const starting = toStaffValues(user, branches.length === 1 ? branches[0].id : "");
  const { control, handleSubmit, formState, setValue } = useForm<StaffFormValues>({
    resolver: zodResolver(staffSchema(user !== null)),
    defaultValues: starting,
  });
  useTyped(formState.isDirty, formState.isSubmitting);

  // A new role brings its own rights; the admin can then tick or untick any of them.
  const role = useWatch({ control, name: "role" });
  const shownRole = useRef(role);
  useEffect(() => {
    if (role === shownRole.current) return;
    shownRole.current = role;
    setValue("rights", [...roleRights(role)], { shouldDirty: true });
  }, [role, setValue]);

  const bodyOf = ({ role, password, rights, refundLimit, ...values }: StaffFormValues) => ({
    ...values,
    ...(roleFixed ? {} : { role }),
    ...(self ? {} : { password }),
    ...toStaffRights({ role, rights, refundLimit }),
  });
  const names: FieldNames = {
    name: t("name"),
    email: t("email"),
    role: { label: t("role"), text: (value) => labels(`role.${value as Role}`) },
    branchId: { label: t("branch"), text: (id) => branches.find((branch) => branch.id === id)?.name ?? null },
    rights: { label: t("rightsTitle"), text: null },
    refundLimit: t("refundLimit"),
  };

  const onSubmit = handleSubmit(async (values) => {
    const send = (save: Save) =>
      user
        ? save.edit<StaffUser>(`/settings/users/${user.id}`, editOf(bodyOf(starting), bodyOf(values), user, TOGETHER), names)
        : save.post<StaffUser>("/settings/users", bodyOf(values));
    const result = await run(send, { success: user ? t("saved") : t("added"), invalidate: TEAM_KEYS });
    // Shows the new name in the top bar at once.
    if (self && result.ok && result.data)
      updateSessionUser({ ...me, name: result.data.name, email: result.data.email, branchId: result.data.branchId });
    if (result.over) onDone();
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>{user ? t("editTitle", { name: user.name }) : t("add")}</DialogTitle>
        <DialogDescription>{self ? t("selfHelp") : user ? t("editHelp") : t("addHelp")}</DialogDescription>
      </DialogHeader>
      <TextField control={control} name="name" required label={t("name")} maxLength={100} autoComplete="off" />
      <TextField control={control} name="email" required label={t("email")} type="email" dir="ltr" maxLength={254} autoComplete="off" />
      {!self && (
        <TextField
          control={control}
          name="password"
          required={!user}
          label={user ? t("newPassword") : t("password")}
          type="password"
          dir="ltr"
          maxLength={PASSWORD_MAX_LENGTH}
          autoComplete="new-password"
          description={user ? t("passwordHelp") : undefined}
        />
      )}
      <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
        {!roleFixed && <SelectField control={control} name="role" label={t("role")} options={options("role", AGENCY_ASSIGNABLE_ROLES)} />}
        <SelectField
          control={control}
          name="branchId"
          required={role !== "admin" && role !== "superadmin"}
          label={t("branch")}
          placeholder={t("chooseBranch")}
          emptyLabel={user && !user.branchId ? t("noBranch") : undefined}
          options={branches.map((branch) => ({ value: branch.id, label: branch.name }))}
        />
      </div>
      {role === "admin" || role === "superadmin" ? (
        <p className="rounded-md bg-muted p-3 text-sm text-muted-foreground">{t("adminRights")}</p>
      ) : (
        <RightsFields control={control} onRoleDefaults={() => setValue("rights", [...roleRights(role)], { shouldDirty: true })} />
      )}
      <DialogFooter>
        <DialogCancel>{common("back")}</DialogCancel>
        <Button type="submit" disabled={formState.isSubmitting}>
          {formState.isSubmitting && <Loader2 className="animate-spin" aria-hidden />} {user ? t("save") : t("add")}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** The rights of a staff member (not an admin), and their daily refund limit when they may give money back. */
function RightsFields({ control, onRoleDefaults }: { control: Control<StaffFormValues>; onRoleDefaults: () => void }) {
  const t = useTranslations("settings.staff");
  const rights = useWatch({ control, name: "rights" });
  return (
    <fieldset className="space-y-3 rounded-md border p-3">
      <legend className="px-1 text-sm font-medium">{t("rightsTitle")}</legend>
      <p className="text-xs text-muted-foreground">{t("rightsHelp")}</p>
      <Controller
        control={control}
        name="rights"
        render={({ field }) => (
          <div className="grid gap-2.5">
            {RIGHTS.map((right) => (
              <label key={right} className="flex cursor-pointer items-start gap-2.5 text-sm">
                <Checkbox
                  className="mt-0.5"
                  checked={field.value.includes(right)}
                  onCheckedChange={(on) =>
                    // Kept in the order of RIGHTS, so an unchanged list compares equal.
                    field.onChange(RIGHTS.filter((r) => (r === right ? on === true : field.value.includes(r))))
                  }
                />
                <span>{t(`rightNames.${RIGHT_MESSAGE_KEYS[right]}`)}</span>
              </label>
            ))}
          </div>
        )}
      />
      <Button type="button" variant="link" size="sm" className="h-auto p-0" onClick={onRoleDefaults}>
        {t("roleDefaults")}
      </Button>
      {rights.includes("money.refund") && (
        <TextField control={control} name="refundLimit" label={t("refundLimit")} amount="words" description={t("refundLimitHelp")} />
      )}
    </fieldset>
  );
}

interface UserDialogProps {
  user: StaffUser | null;
  onClose: () => void;
}

/** Ends a person's access; the account can be brought back later. */
export function DeactivateDialog({ user, onClose }: UserDialogProps) {
  return (
    <Dialog open={user !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">{user && <Deactivate key={user.id} user={user} onDone={onClose} />}</DialogContent>
    </Dialog>
  );
}

function Deactivate({ user, onDone }: { user: StaffUser; onDone: () => void }) {
  const t = useTranslations("settings.staff");
  const common = useTranslations("common");
  const run = useApiAction();
  const [busy, setBusy] = useState(false);

  const confirm = async () => {
    setBusy(true);
    const result = await run(() => api.del(`/settings/users/${user.id}`), { success: t("deactivated", { name: user.name }), invalidate: TEAM_KEYS });
    setBusy(false);
    if (result.over) onDone();
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>{t("deactivateTitle", { name: user.name })}</DialogTitle>
        <DialogDescription>{t("deactivateHelp")}</DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <DialogCancel>{common("back")}</DialogCancel>
        <Button type="button" variant="destructive" disabled={busy} onClick={() => void confirm()}>
          {busy && <Loader2 className="animate-spin" aria-hidden />} {t("deactivate")}
        </Button>
      </DialogFooter>
    </>
  );
}

/**
 * Two-step sign-in off for someone who lost their phone: they sign in with
 * the password alone and set it up again. Their open sign-ins end.
 */
export function ResetTwoFactorDialog({ user, onClose }: UserDialogProps) {
  return (
    <Dialog open={user !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">{user && <ResetTwoFactor key={user.id} user={user} onDone={onClose} />}</DialogContent>
    </Dialog>
  );
}

function ResetTwoFactor({ user, onDone }: { user: StaffUser; onDone: () => void }) {
  const t = useTranslations("settings.staff");
  const common = useTranslations("common");
  const run = useApiAction();
  const [busy, setBusy] = useState(false);

  const confirm = async () => {
    setBusy(true);
    const result = await run((save) => save.post(`/settings/users/${user.id}/two-factor/reset`), {
      success: t("twoFactorReset", { name: user.name }),
      invalidate: TEAM_KEYS,
    });
    setBusy(false);
    if (result.over) onDone();
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>{t("resetTwoFactorTitle", { name: user.name })}</DialogTitle>
        <DialogDescription>{t("resetTwoFactorHelp")}</DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <DialogCancel>{common("back")}</DialogCancel>
        <Button type="button" variant="destructive" disabled={busy} onClick={() => void confirm()}>
          {busy && <Loader2 className="animate-spin" aria-hidden />} {t("resetTwoFactor")}
        </Button>
      </DialogFooter>
    </>
  );
}

/** Gives a former staff member their access back, in an open branch. */
export function ReactivateDialog({ user, onClose }: UserDialogProps) {
  return (
    <Dialog open={user !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">{user && <Reactivate key={user.id} user={user} onDone={onClose} />}</DialogContent>
    </Dialog>
  );
}

function Reactivate({ user, onDone }: { user: StaffUser; onDone: () => void }) {
  const t = useTranslations("settings.staff");
  const common = useTranslations("common");
  const run = useApiAction();
  const branches = useOpenBranches();
  const labels = useTranslations("labels");
  const needsBranch = !isAgencyAdmin(user);
  const { control, handleSubmit, formState } = useForm({
    resolver: zodResolver(z.object({ branchId: needsBranch ? z.string().min(1, { error: () => tr("settings.rules.branch") }) : z.string() })),
    // Their last branch, unless it closed meanwhile.
    defaultValues: { branchId: branches.find((branch) => branch.id === user.branchId)?.id ?? "" },
  });
  useTyped(formState.isDirty, formState.isSubmitting);

  const onSubmit = handleSubmit(async (values) => {
    const result = await run((save) => save.post(`/settings/users/${user.id}/reactivate`, values), {
      success: t("reactivated", { name: user.name }),
      invalidate: TEAM_KEYS,
    });
    if (result.over) onDone();
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>{t("reactivateTitle", { name: user.name })}</DialogTitle>
        <DialogDescription>{t("reactivateHelp", { role: labels(`role.${user.role}`) })}</DialogDescription>
      </DialogHeader>
      <SelectField
        control={control}
        name="branchId"
        required={needsBranch}
        label={t("branch")}
        placeholder={t("chooseBranch")}
        emptyLabel={needsBranch ? undefined : t("noBranch")}
        options={branches.map((branch) => ({ value: branch.id, label: branch.name }))}
      />
      <DialogFooter>
        <DialogCancel>{common("back")}</DialogCancel>
        <Button type="submit" disabled={formState.isSubmitting}>
          {formState.isSubmitting && <Loader2 className="animate-spin" aria-hidden />} {t("reactivate")}
        </Button>
      </DialogFooter>
    </form>
  );
}

"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { z } from "zod";
import { SelectField } from "@/components/form/SelectField";
import { TextField } from "@/components/form/TextField";
import { useSessionUser } from "@/components/shell/SessionContext";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api } from "@/lib/api/client";
import { isAgencyAdmin, useApiAction, useBranches } from "@/lib/api/queries";
import type { StaffUser } from "@/lib/api/types";
import { AGENCY_ASSIGNABLE_ROLES } from "@/lib/api/values";
import { PASSWORD_MAX_LENGTH } from "@/lib/forms/rules";
import { staffSchema, toStaffValues, type StaffFormValues } from "@/lib/forms/settings";
import { ROLE_LABELS, updateSessionUser } from "@/lib/session";
import { TEAM_KEYS } from "./settings-utils";

const ROLE_OPTIONS = AGENCY_ASSIGNABLE_ROLES.map((value) => ({ value, label: ROLE_LABELS[value] }));

/** Branches staff can work in: closed ones are left out. */
function useOpenBranches() {
  const { data = [] } = useBranches();
  return data.filter((branch) => !branch.closedAt);
}

/** Adds a staff account, or edits `user`. */
export function StaffFormDialog({ open, user, onClose }: { open: boolean; user: StaffUser | null; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
        {open && <StaffForm key={user?.id ?? "new"} user={user} onDone={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function StaffForm({ user, onDone }: { user: StaffUser | null; onDone: () => void }) {
  const me = useSessionUser();
  const run = useApiAction();
  const branches = useOpenBranches();
  const self = user?.id === me.id;
  // Nobody changes their own role, and a platform admin's role is not an agency's to give.
  const roleFixed = self || user?.role === "superadmin";
  const { control, handleSubmit, formState } = useForm<StaffFormValues>({
    resolver: zodResolver(staffSchema(user !== null)),
    defaultValues: toStaffValues(user, branches.length === 1 ? branches[0].id : ""),
  });

  const onSubmit = handleSubmit(async ({ role, password, ...values }) => {
    const body = { ...values, ...(roleFixed ? {} : { role }), ...(self ? {} : { password }) };
    const save = () => (user ? api.patch<StaffUser>(`/settings/users/${user.id}`, body) : api.post<StaffUser>("/settings/users", body));
    const result = await run(save, { success: user ? "تم حفظ بيانات الحساب" : "تمت إضافة الموظف", invalidate: TEAM_KEYS });
    if (!result.ok) return;
    // Shows the new name in the top bar at once.
    if (self) updateSessionUser({ ...me, name: result.data.name, email: result.data.email, branchId: result.data.branchId });
    onDone();
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>{user ? `تعديل حساب ${user.name}` : "إضافة موظف"}</DialogTitle>
        <DialogDescription>
          {self
            ? "صلاحيتك يغيرها مدير آخر، وكلمة مرورك تغيرها من تبويب «حسابي»."
            : user
              ? "تغيير كلمة المرور يُخرج الموظف من كل أجهزته."
              : "يدخل الموظف بالبريد وكلمة المرور التي تختارها، ويمكنه تغييرها من حسابه."}
        </DialogDescription>
      </DialogHeader>
      <TextField control={control} name="name" label="الاسم الكامل" maxLength={100} autoComplete="off" />
      <TextField control={control} name="email" label="البريد الإلكتروني (للدخول)" type="email" dir="ltr" maxLength={254} autoComplete="off" />
      {!self && (
        <TextField
          control={control}
          name="password"
          label={user ? "كلمة مرور جديدة (اختياري)" : "كلمة المرور"}
          type="password"
          dir="ltr"
          maxLength={PASSWORD_MAX_LENGTH}
          autoComplete="new-password"
          description={user ? "اتركها فارغة للإبقاء على الحالية." : undefined}
        />
      )}
      <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
        {!roleFixed && <SelectField control={control} name="role" label="الصلاحية" options={ROLE_OPTIONS} />}
        <SelectField
          control={control}
          name="branchId"
          label="الفرع"
          placeholder="اختر الفرع"
          emptyLabel={user && !user.branchId ? "بدون فرع" : undefined}
          options={branches.map((branch) => ({ value: branch.id, label: branch.name }))}
        />
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          رجوع
        </Button>
        <Button type="submit" disabled={formState.isSubmitting}>
          {formState.isSubmitting && <Loader2 className="animate-spin" aria-hidden />} {user ? "حفظ" : "إضافة الموظف"}
        </Button>
      </DialogFooter>
    </form>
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
  const run = useApiAction();
  const [busy, setBusy] = useState(false);

  const confirm = async () => {
    setBusy(true);
    const result = await run(() => api.del(`/settings/users/${user.id}`), { success: `تم تعطيل حساب ${user.name}`, invalidate: TEAM_KEYS });
    setBusy(false);
    if (result.ok) onDone();
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>تعطيل حساب {user.name}؟</DialogTitle>
        <DialogDescription>يُخرج فوراً من كل أجهزته ولا يستطيع الدخول. يبقى ما سجله باسمه، ويمكنك إعادة تفعيل الحساب لاحقاً.</DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          رجوع
        </Button>
        <Button type="button" variant="destructive" disabled={busy} onClick={() => void confirm()}>
          {busy && <Loader2 className="animate-spin" aria-hidden />} تعطيل الحساب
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
  const run = useApiAction();
  const branches = useOpenBranches();
  const needsBranch = !isAgencyAdmin(user);
  const { control, handleSubmit, formState } = useForm({
    resolver: zodResolver(z.object({ branchId: needsBranch ? z.string().min(1, "اختر الفرع الذي يعمل فيه الموظف") : z.string() })),
    // Their last branch, unless it closed meanwhile.
    defaultValues: { branchId: branches.find((branch) => branch.id === user.branchId)?.id ?? "" },
  });

  const onSubmit = handleSubmit(async (values) => {
    const result = await run(() => api.post(`/settings/users/${user.id}/reactivate`, values), {
      success: `أُعيد تفعيل حساب ${user.name}`,
      invalidate: TEAM_KEYS,
    });
    if (result.ok) onDone();
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>إعادة تفعيل حساب {user.name}</DialogTitle>
        <DialogDescription>يدخل بالبريد وكلمة المرور السابقين وبصلاحية «{ROLE_LABELS[user.role]}». يمكنك تغييرها بعد التفعيل.</DialogDescription>
      </DialogHeader>
      <SelectField
        control={control}
        name="branchId"
        label="الفرع"
        placeholder="اختر الفرع"
        emptyLabel={needsBranch ? undefined : "بدون فرع"}
        options={branches.map((branch) => ({ value: branch.id, label: branch.name }))}
      />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          رجوع
        </Button>
        <Button type="submit" disabled={formState.isSubmitting}>
          {formState.isSubmitting && <Loader2 className="animate-spin" aria-hidden />} إعادة التفعيل
        </Button>
      </DialogFooter>
    </form>
  );
}

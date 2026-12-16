"use client";

import { Section } from "@/components/data/Section";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { KeyRound, Loader2 } from "lucide-react";
import { TextField } from "@/components/form/TextField";
import { useSessionUser } from "@/components/shell/SessionContext";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api/client";
import { queryKeys, useApiAction } from "@/lib/api/queries";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@/lib/forms/rules";
import { passwordSchema } from "@/lib/forms/settings";
import { isImpersonating, ROLE_LABELS } from "@/lib/session";

/** The signed-in user's own account: who they are, and changing their password. */
export function AccountPanel() {
  const user = useSessionUser();
  return (
    <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
      <Section title="بيانات الحساب" description="يغيرها مدير الوكالة من صفحة الإعدادات.">
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 p-5 text-sm">
          <dt className="text-muted-foreground">الاسم</dt>
          <dd className="font-bold">{user.name}</dd>
          <dt className="text-muted-foreground">البريد الإلكتروني</dt>
          <dd className="min-w-0 font-bold break-words">
            <bdi dir="ltr">{user.email}</bdi>
          </dd>
          <dt className="text-muted-foreground">الصلاحية</dt>
          <dd className="font-bold">{ROLE_LABELS[user.role]}</dd>
        </dl>
      </Section>
      <Section title="تغيير كلمة المرور" description="تبقى داخلاً على هذا الجهاز، ويُطلب الدخول من جديد على الأجهزة الأخرى.">
        {/* Support acting as this user must not take over the account (the API refuses too). */}
        {isImpersonating() ? (
          <p className="p-5 text-sm text-muted-foreground">غير متاح أثناء جلسة الدعم الفني.</p>
        ) : (
          <PasswordForm email={user.email} />
        )}
      </Section>
    </div>
  );
}

function PasswordForm({ email }: { email: string }) {
  const run = useApiAction();
  const { control, handleSubmit, formState, reset } = useForm({
    resolver: zodResolver(passwordSchema),
    defaultValues: { currentPassword: "", newPassword: "", confirmation: "" },
  });

  const onSubmit = handleSubmit(async ({ currentPassword, newPassword }) => {
    const result = await run(() => api.post("/auth/password", { currentPassword, newPassword }), {
      success: "تم تغيير كلمة المرور",
      invalidate: [queryKeys.activity],
    });
    if (result.ok) reset();
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4 p-5">
      {/* Tells password managers which account the new password belongs to. */}
      <input type="email" name="username" value={email} autoComplete="username" readOnly hidden />
      <TextField
        control={control}
        name="currentPassword"
        label="كلمة المرور الحالية"
        type="password"
        dir="ltr"
        maxLength={PASSWORD_MAX_LENGTH}
        autoComplete="current-password"
      />
      <TextField
        control={control}
        name="newPassword"
        label="كلمة المرور الجديدة"
        type="password"
        dir="ltr"
        maxLength={PASSWORD_MAX_LENGTH}
        autoComplete="new-password"
        description={`${PASSWORD_MIN_LENGTH} أحرف على الأقل.`}
      />
      <TextField
        control={control}
        name="confirmation"
        label="أعد كتابة كلمة المرور الجديدة"
        type="password"
        dir="ltr"
        maxLength={PASSWORD_MAX_LENGTH}
        autoComplete="new-password"
      />
      <Button type="submit" disabled={formState.isSubmitting}>
        {formState.isSubmitting ? <Loader2 className="animate-spin" aria-hidden /> : <KeyRound aria-hidden />} تغيير كلمة المرور
      </Button>
    </form>
  );
}

"use client";

import { Section } from "@/components/data/Section";
import { useTranslations } from "use-intl";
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
import { isImpersonating } from "@/lib/session";
import { TwoFactorSection } from "./TwoFactorSection";

/** The signed-in user's own account: who they are, two-step sign-in, and changing their password. */
export function AccountPanel() {
  const t = useTranslations("settings.account");
  const labels = useTranslations("labels");
  const user = useSessionUser();
  return (
    <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
      <div className="space-y-5">
        <Section title={t("details")} description={t("detailsHelp")}>
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 p-5 text-sm">
            <dt className="text-muted-foreground">{t("name")}</dt>
            <dd className="font-bold">{user.name}</dd>
            <dt className="text-muted-foreground">{t("email")}</dt>
            <dd className="min-w-0 font-bold break-words">
              <bdi dir="ltr">{user.email}</bdi>
            </dd>
            <dt className="text-muted-foreground">{t("role")}</dt>
            <dd className="font-bold">{labels(`role.${user.role}`)}</dd>
          </dl>
        </Section>
        <TwoFactorSection />
      </div>
      <Section title={t("password")} description={t("passwordHelp")}>
        {/* Support acting as this user must not take over the account (the API refuses too). */}
        {isImpersonating() ? <p className="p-5 text-sm text-muted-foreground">{t("support")}</p> : <PasswordForm email={user.email} />}
      </Section>
    </div>
  );
}

function PasswordForm({ email }: { email: string }) {
  const t = useTranslations("settings.account");
  const run = useApiAction();
  const { control, handleSubmit, formState, reset } = useForm({
    resolver: zodResolver(passwordSchema),
    defaultValues: { currentPassword: "", newPassword: "", confirmation: "" },
  });

  const onSubmit = handleSubmit(async ({ currentPassword, newPassword }) => {
    const result = await run(() => api.post("/auth/password", { currentPassword, newPassword }), {
      success: t("changed"),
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
        required
        label={t("current")}
        type="password"
        dir="ltr"
        maxLength={PASSWORD_MAX_LENGTH}
        autoComplete="current-password"
      />
      <TextField
        control={control}
        name="newPassword"
        required
        label={t("new")}
        type="password"
        dir="ltr"
        maxLength={PASSWORD_MAX_LENGTH}
        autoComplete="new-password"
        description={t("newHelp", { min: String(PASSWORD_MIN_LENGTH) })}
      />
      <TextField
        control={control}
        name="confirmation"
        required
        label={t("confirm")}
        type="password"
        dir="ltr"
        maxLength={PASSWORD_MAX_LENGTH}
        autoComplete="new-password"
      />
      <Button type="submit" disabled={formState.isSubmitting}>
        {formState.isSubmitting ? <Loader2 className="animate-spin" aria-hidden /> : <KeyRound aria-hidden />} {t("password")}
      </Button>
    </form>
  );
}

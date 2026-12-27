"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Building2, Loader2, Lock, Mail, User } from "lucide-react";
import { useTranslations } from "use-intl";
import { AuthCard } from "@/components/auth/AuthCard";
import { FormAlert } from "@/components/form/FormAlert";
import { TextField } from "@/components/form/TextField";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { api, errorMessage, type SessionResponse } from "@/lib/api";
import { cleanSubdomain, registerSchema } from "@/lib/forms/auth";
import { startSession } from "@/lib/session";

export function RegisterView() {
  const t = useTranslations("auth");
  const router = useRouter();
  // The API's refusal (subdomain or email taken, ...).
  const [serverError, setServerError] = useState<string>();
  const form = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: { agencyName: "", subdomain: "", adminName: "", email: "", password: "" },
    mode: "onTouched",
  });

  const onSubmit = form.handleSubmit(async (values) => {
    setServerError(undefined);
    try {
      const session = await api.post<SessionResponse>("/auth/register", values, { fallback: t("register.failed") });
      startSession(session);
      router.replace("/");
    } catch (err) {
      setServerError(errorMessage(err, t("register.failed")));
    }
  });

  const submitting = form.formState.isSubmitting;

  return (
    <AuthCard
      wide
      title={t("register.title")}
      subtitle={t("register.subtitle")}
      footer={
        <span className="text-muted-foreground">
          {t.rich("register.haveAccount", {
            link: (chunks) => (
              <Link href="/login" className="font-bold text-blue-700 hover:underline">
                {chunks}
              </Link>
            ),
          })}
        </span>
      }
    >
      <form onSubmit={onSubmit} noValidate>
        <FieldGroup>
          <FormAlert message={serverError} />
          <TextField
            control={form.control}
            name="agencyName"
            label={t("register.agencyName")}
            icon={Building2}
            autoComplete="organization"
            placeholder={t("register.agencyPlaceholder")}
          />
          <TextField
            control={form.control}
            name="subdomain"
            label={t("register.subdomain")}
            placeholder="agency-name"
            autoComplete="off"
            spellCheck={false}
            dir="ltr"
            normalize={cleanSubdomain}
            description={t("register.subdomainHelp")}
            addon={
              <span dir="ltr" className="flex items-center rounded-lg border bg-muted px-3 text-sm text-muted-foreground">
                .elnouzalaa.com
              </span>
            }
          />
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField
              control={form.control}
              name="adminName"
              label={t("register.adminName")}
              icon={User}
              autoComplete="name"
              placeholder={t("register.adminPlaceholder")}
            />
            <TextField
              control={form.control}
              name="email"
              label={t("email")}
              icon={Mail}
              type="email"
              autoComplete="email"
              placeholder="admin@agency.com"
              dir="ltr"
            />
          </div>
          <TextField
            control={form.control}
            name="password"
            label={t("password")}
            icon={Lock}
            type="password"
            autoComplete="new-password"
            placeholder="••••••••"
            dir="ltr"
            description={t("register.passwordHelp")}
          />
          <Button type="submit" size="lg" disabled={submitting} className="w-full font-bold">
            {submitting && <Loader2 className="animate-spin" aria-hidden />}
            {submitting ? t("register.submitting") : t("register.submit")}
          </Button>
        </FieldGroup>
      </form>
    </AuthCard>
  );
}

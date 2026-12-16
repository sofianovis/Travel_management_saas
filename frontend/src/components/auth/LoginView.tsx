"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Lock, LogIn, Mail } from "lucide-react";
import { useTranslations } from "use-intl";
import { AuthCard } from "@/components/auth/AuthCard";
import { FormAlert } from "@/components/form/FormAlert";
import { TextField } from "@/components/form/TextField";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { api, ApiError, errorMessage, type SessionResponse } from "@/lib/api";
import { loginSchema } from "@/lib/forms/auth";
import { safeNextPath, startSession } from "@/lib/session";

export function LoginView() {
  const t = useTranslations("auth");
  const router = useRouter();
  // The API's refusal (wrong credentials, suspended agency, too many attempts...).
  const [serverError, setServerError] = useState<string>();
  const form = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
    mode: "onTouched",
  });

  const onSubmit = form.handleSubmit(async (values) => {
    setServerError(undefined);
    try {
      // The API sets the httpOnly refresh cookie; the access token stays in memory.
      const session = await api.post<SessionResponse>("/auth/login", values);
      startSession(session);
      // Back to the page that asked for a sign-in (same-site paths only).
      router.replace(safeNextPath(new URLSearchParams(window.location.search).get("next")));
    } catch (err) {
      const wrong = err instanceof ApiError && err.status === 401;
      setServerError(wrong ? t("login.wrongCredentials") : errorMessage(err, t("login.failed")));
    }
  });

  const submitting = form.formState.isSubmitting;

  return (
    <AuthCard
      title={t("login.title")}
      subtitle={t("login.subtitle")}
      footer={
        <span className="text-muted-foreground">
          {t.rich("login.newAgency", {
            link: (chunks) => (
              <Link href="/register" className="font-bold text-primary hover:underline">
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
            name="email"
            label={t("email")}
            icon={Mail}
            type="email"
            autoComplete="email"
            placeholder="admin@agency.com"
            dir="ltr"
          />
          <TextField
            control={form.control}
            name="password"
            label={t("password")}
            icon={Lock}
            type="password"
            autoComplete="current-password"
            placeholder="••••••••"
            dir="ltr"
            description={t("login.forgotten")}
          />
          <Button type="submit" size="lg" disabled={submitting} className="w-full font-bold">
            {submitting ? <Loader2 className="animate-spin" aria-hidden /> : <LogIn aria-hidden />}
            {submitting ? t("login.submitting") : t("login.submit")}
          </Button>
        </FieldGroup>
      </form>
    </AuthCard>
  );
}

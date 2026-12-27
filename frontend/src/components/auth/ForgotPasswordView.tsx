"use client";

import { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import { Loader2, Mail, MailCheck, Send } from "lucide-react";
import { useTranslations } from "use-intl";
import { AuthCard } from "@/components/auth/AuthCard";
import { ReadFailed } from "@/components/data/ReadFailed";
import { FormAlert } from "@/components/form/FormAlert";
import { TextField } from "@/components/form/TextField";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import { api, errorMessage } from "@/lib/api";
import { forgotPasswordSchema } from "@/lib/forms/auth";

/**
 * "Forgot password?" (phase 1, piece 6): asks for a link by email. The
 * answer never says whether the address has an account. In production,
 * before an email service is set up, the page says to ask the agency admin.
 */
export function ForgotPasswordView() {
  const t = useTranslations("auth");
  const reading = useTranslations("common.reading");
  const { data, error } = useQuery({
    queryKey: ["auth", "password-reset"],
    queryFn: () => api.get<{ available: boolean }>("/auth/password-reset"),
    staleTime: Infinity,
  });
  // The address a link was asked for: the page then says to look in the mailbox.
  const [sentTo, setSentTo] = useState<string>();

  const back = (
    <Link href="/login" className="font-bold text-blue-700 hover:underline">
      {t("forgot.back")}
    </Link>
  );

  let content;
  if (!data) content = error ? <ReadFailed error={error}>{reading("noData")}</ReadFailed> : <Skeleton className="h-36 w-full" />;
  else if (!data.available) content = <p className="text-sm">{t("login.forgotten")}</p>;
  else if (sentTo) content = <Sent email={sentTo} onAgain={() => setSentTo(undefined)} />;
  else content = <Ask onSent={setSentTo} />;

  return (
    <AuthCard title={sentTo ? t("forgot.sentTitle") : t("forgot.title")} subtitle={sentTo ? "" : t("forgot.subtitle")} footer={back}>
      {content}
    </AuthCard>
  );
}

function Ask({ onSent }: { onSent: (email: string) => void }) {
  const t = useTranslations("auth");
  const [serverError, setServerError] = useState<string>();
  const form = useForm({ resolver: zodResolver(forgotPasswordSchema), defaultValues: { email: "" }, mode: "onTouched" });

  const onSubmit = form.handleSubmit(async ({ email }) => {
    setServerError(undefined);
    try {
      await api.post("/auth/password-reset", { email });
      onSent(email);
    } catch (err) {
      // Too many requests, or no email service: the API says which.
      setServerError(errorMessage(err, t("login.failed")));
    }
  });

  const busy = form.formState.isSubmitting;
  return (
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
          autoFocus
        />
        <Button type="submit" size="lg" disabled={busy} className="w-full font-bold">
          {busy ? <Loader2 className="animate-spin" aria-hidden /> : <Send aria-hidden />}
          {busy ? t("forgot.sending") : t("forgot.send")}
        </Button>
      </FieldGroup>
    </form>
  );
}

function Sent({ email, onAgain }: { email: string; onAgain: () => void }) {
  const t = useTranslations("auth.forgot");
  return (
    <div className="space-y-5 text-center">
      <MailCheck aria-hidden className="mx-auto size-12 text-green-600" />
      <p className="text-sm leading-relaxed" role="status">
        {t.rich("sent", {
          email,
          // The address reads left to right inside an Arabic sentence too, and
          // stays on one line when it fits (it would break at "-" otherwise).
          address: (chunks) => (
            <bdi dir="ltr" className="inline-block max-w-full font-bold break-all">
              {chunks}
            </bdi>
          ),
        })}
      </p>
      <Button type="button" variant="outline" onClick={onAgain}>
        {t("again")}
      </Button>
    </div>
  );
}

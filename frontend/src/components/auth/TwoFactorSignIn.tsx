"use client";

import { useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { KeyRound, Loader2, ShieldCheck } from "lucide-react";
import { useTranslations } from "use-intl";
import { FormAlert } from "@/components/form/FormAlert";
import { TextField } from "@/components/form/TextField";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { api, ApiError, errorMessage, type SessionResponse, type TwoFactorSetup } from "@/lib/api";
import { codeSchema } from "@/lib/forms/auth";
import { QrStep } from "./TwoFactorParts";

interface StepProps {
  ticket: string;
  /** The API's answer once the code is accepted. */
  onSession: (session: SessionResponse) => void;
  /** Back to the password, with the reason when there is one (the 5-minute ticket ran out). */
  onRestart: (message?: string) => void;
}

/** After the password: the code from the phone app, or a recovery code. */
export function CodeStep({ ticket, onSession, onRestart }: StepProps) {
  const t = useTranslations("auth.twoFactor");
  return (
    <CodeForm path="/auth/login/code" ticket={ticket} onSession={onSession} onRestart={onRestart} submit={t("verify")} submitting={t("verifying")} />
  );
}

/** The platform admin's sign-in while two-step sign-in is not set up: the QR code, then the first code. */
export function SetupStep({ setup, ...props }: StepProps & { setup: TwoFactorSetup }) {
  const t = useTranslations("auth.twoFactor");
  return (
    <CodeForm path="/auth/login/enable" {...props} first submit={t("enable")} submitting={t("enabling")}>
      <QrStep setup={setup} />
    </CodeForm>
  );
}

function CodeForm({
  path,
  ticket,
  onSession,
  onRestart,
  first = false,
  submit,
  submitting,
  children,
}: StepProps & { path: string; first?: boolean; submit: string; submitting: string; children?: ReactNode }) {
  const t = useTranslations("auth.twoFactor");
  const auth = useTranslations("auth.login");
  // The API's refusal (wrong code, too many tries...).
  const [serverError, setServerError] = useState<string>();
  const form = useForm({ resolver: zodResolver(codeSchema), defaultValues: { code: "" }, mode: "onTouched" });

  const onSubmit = form.handleSubmit(async ({ code }) => {
    setServerError(undefined);
    try {
      onSession(await api.post<SessionResponse>(path, { ticket, code }));
    } catch (err) {
      // 401: the ticket ran out or the account changed; the password is asked again.
      if (err instanceof ApiError && err.status === 401) return onRestart(errorMessage(err, auth("failed")));
      setServerError(errorMessage(err, auth("failed")));
    }
  });

  const busy = form.formState.isSubmitting;
  return (
    <form onSubmit={onSubmit} noValidate>
      <FieldGroup>
        {children}
        <FormAlert message={serverError} />
        <TextField
          control={form.control}
          name="code"
          label={first ? t("firstCode") : t("code")}
          icon={KeyRound}
          autoComplete="one-time-code"
          // Recovery codes have letters: a digits-only keyboard only when setting up.
          inputMode={first ? "numeric" : "text"}
          maxLength={20}
          dir="ltr"
          autoFocus
          description={first ? undefined : t("codeHelp")}
        />
        <Button type="submit" size="lg" disabled={busy} className="w-full font-bold">
          {busy ? <Loader2 className="animate-spin" aria-hidden /> : <ShieldCheck aria-hidden />}
          {busy ? submitting : submit}
        </Button>
        <Button type="button" variant="ghost" onClick={() => onRestart()}>
          {t("back")}
        </Button>
      </FieldGroup>
    </form>
  );
}

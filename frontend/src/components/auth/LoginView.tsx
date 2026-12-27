"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Lock, LogIn, Mail } from "lucide-react";
import { useTranslations } from "use-intl";
import { toast } from "sonner";
import { AuthCard } from "@/components/auth/AuthCard";
import { CodeStep, SetupStep } from "@/components/auth/TwoFactorSignIn";
import { RecoveryCodes } from "@/components/auth/TwoFactorParts";
import { FormAlert } from "@/components/form/FormAlert";
import { TextField } from "@/components/form/TextField";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { api, ApiError, errorMessage, type SessionResponse, type SignInStep, type TwoFactorSetup } from "@/lib/api";
import { loginSchema } from "@/lib/forms/auth";
import { safeNextPath, startSession } from "@/lib/session";

/**
 * Where the sign-in stands. With two-step sign-in, the right password leads
 * to the code ("code"), or, for a platform admin who has not set it up, to
 * the QR code ("setup") and then the recovery codes ("codes").
 */
type Step =
  | { kind: "password" }
  | { kind: "code"; ticket: string }
  | { kind: "setup"; ticket: string; setup: TwoFactorSetup }
  | { kind: "codes"; session: SessionResponse };

export function LoginView() {
  const t = useTranslations("auth");
  const router = useRouter();
  const [step, setStep] = useState<Step>({ kind: "password" });
  // Kept when the code step sends the person back to the password.
  const [email, setEmail] = useState("");
  const [notice, setNotice] = useState<string>();

  // The API has set the httpOnly refresh cookie; the access token stays in memory.
  const finish = (session: SessionResponse) => {
    startSession(session);
    // Back to the page that asked for a sign-in (same-site paths only).
    router.replace(safeNextPath(new URLSearchParams(window.location.search).get("next")));
  };

  const afterPassword = async (reply: SessionResponse | SignInStep) => {
    if (!("twoFactor" in reply)) return finish(reply);
    if (reply.twoFactor === "code") return setStep({ kind: "code", ticket: reply.ticket });
    const setup = await api.post<TwoFactorSetup>("/auth/login/setup", { ticket: reply.ticket });
    setStep({ kind: "setup", ticket: reply.ticket, setup });
  };

  const afterCode = (session: SessionResponse) => {
    if (session.recoveryCodes) return setStep({ kind: "codes", session });
    // A recovery code was used: say how many are left, and where to make new ones.
    if (session.recoveryCodesLeft !== undefined)
      toast.warning(t("twoFactor.recoveryUsed", { left: session.recoveryCodesLeft }), { duration: 15_000 });
    finish(session);
  };

  const restart = (message?: string) => {
    setNotice(message);
    setStep({ kind: "password" });
  };

  if (step.kind === "code") {
    return (
      <AuthCard title={t("twoFactor.codeTitle")} subtitle={t("twoFactor.codeSubtitle")}>
        <CodeStep ticket={step.ticket} onSession={afterCode} onRestart={restart} />
      </AuthCard>
    );
  }
  if (step.kind === "setup") {
    return (
      <AuthCard title={t("twoFactor.setupTitle")} subtitle={t("twoFactor.setupSubtitle")}>
        <SetupStep ticket={step.ticket} setup={step.setup} onSession={afterCode} onRestart={restart} />
      </AuthCard>
    );
  }
  if (step.kind === "codes") {
    return (
      <AuthCard title={t("twoFactor.codesTitle")} subtitle={step.session.user.email}>
        <RecoveryCodes codes={step.session.recoveryCodes ?? []} email={step.session.user.email} onDone={() => finish(step.session)} />
      </AuthCard>
    );
  }
  return <PasswordStep email={email} notice={notice} onEmail={setEmail} onReply={afterPassword} />;
}

/** The first step: email and password. */
function PasswordStep({
  email,
  notice,
  onEmail,
  onReply,
}: {
  email: string;
  /** Why the person is back here (e.g. the code step ran out of time). */
  notice?: string;
  onEmail: (email: string) => void;
  onReply: (reply: SessionResponse | SignInStep) => Promise<void>;
}) {
  const t = useTranslations("auth");
  // The API's refusal (wrong credentials, suspended agency, too many attempts...).
  const [serverError, setServerError] = useState<string | undefined>(notice);
  const form = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email, password: "" },
    mode: "onTouched",
  });

  const onSubmit = form.handleSubmit(async (values) => {
    setServerError(undefined);
    onEmail(values.email);
    try {
      await onReply(await api.post<SessionResponse | SignInStep>("/auth/login", values));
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
              <Link href="/register" className="font-bold text-blue-700 hover:underline">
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
            description={
              <Link href="/forgot-password" className="font-medium text-blue-700 hover:underline">
                {t("login.forgotLink")}
              </Link>
            }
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

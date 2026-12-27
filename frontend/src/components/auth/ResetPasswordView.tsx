"use client";

import { useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { KeyRound, Loader2, Lock, RotateCcw } from "lucide-react";
import { useTranslations } from "use-intl";
import { toast } from "sonner";
import { AuthCard } from "@/components/auth/AuthCard";
import { FormAlert } from "@/components/form/FormAlert";
import { TextField } from "@/components/form/TextField";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import { api, errorMessage } from "@/lib/api";
import { resetPasswordSchema } from "@/lib/forms/auth";

// The link's secret comes after "#", so it never reaches a server log. Once
// read, it is removed from the address bar and the browser history, and kept
// here for the page.
let linkToken: string | null = null;

/** The secret in the address, else the one already taken from it. */
const getLinkToken = () => window.location.hash.slice(1) || linkToken;
/** The server has no address hash: undefined renders a placeholder. */
const getServerLinkToken = () => undefined;

function subscribeToLink(onChange: () => void) {
  const take = () => {
    const fromLink = window.location.hash.slice(1);
    if (!fromLink) return;
    linkToken = fromLink;
    window.history.replaceState(null, "", window.location.pathname);
    onChange();
  };
  take();
  // A second link pasted into the same tab changes only the hash.
  window.addEventListener("hashchange", take);
  return () => window.removeEventListener("hashchange", take);
}

/** The page the "forgot password" email opens (phase 1, piece 6). */
export function ResetPasswordView() {
  const t = useTranslations("auth");
  // undefined: on the server; null: the link has no secret.
  const token = useSyncExternalStore(subscribeToLink, getLinkToken, getServerLinkToken);

  const back = (
    <Link href="/login" className="font-bold text-blue-700 hover:underline">
      {t("forgot.back")}
    </Link>
  );

  let content;
  if (token === undefined) content = <Skeleton className="h-52 w-full" />;
  else if (token === null)
    content = (
      <div className="space-y-5">
        <FormAlert message={t("reset.missing")} />
        <AskAgain />
      </div>
    );
  else content = <NewPasswordForm token={token} />;

  return (
    <AuthCard title={t("reset.title")} subtitle={t("reset.subtitle")} footer={back}>
      {content}
    </AuthCard>
  );
}

/** Back to "Forgot password?", for a link that is incomplete, used or too old. */
function AskAgain() {
  const t = useTranslations("auth.reset");
  return (
    <Button asChild variant="outline" className="w-full">
      <Link href="/forgot-password">
        <RotateCcw aria-hidden />
        {t("askAgain")}
      </Link>
    </Button>
  );
}

function NewPasswordForm({ token }: { token: string }) {
  const t = useTranslations("auth");
  const router = useRouter();
  const [serverError, setServerError] = useState<string>();
  const form = useForm({ resolver: zodResolver(resetPasswordSchema), defaultValues: { password: "", confirmation: "" }, mode: "onTouched" });

  const onSubmit = form.handleSubmit(async ({ password }) => {
    setServerError(undefined);
    try {
      await api.post("/auth/password-reset/confirm", { token, password });
      toast.success(t("reset.done"));
      router.replace("/login");
    } catch (err) {
      // Mostly a link already used or older than 30 minutes: the API says so.
      setServerError(errorMessage(err, t("login.failed")));
    }
  });

  const busy = form.formState.isSubmitting;
  return (
    <form onSubmit={onSubmit} noValidate>
      <FieldGroup>
        <FormAlert message={serverError} />
        {serverError && <AskAgain />}
        <TextField
          control={form.control}
          name="password"
          label={t("reset.password")}
          icon={Lock}
          type="password"
          autoComplete="new-password"
          placeholder="••••••••"
          dir="ltr"
          autoFocus
        />
        <TextField
          control={form.control}
          name="confirmation"
          label={t("reset.confirm")}
          icon={Lock}
          type="password"
          autoComplete="new-password"
          placeholder="••••••••"
          dir="ltr"
        />
        <Button type="submit" size="lg" disabled={busy} className="w-full font-bold">
          {busy ? <Loader2 className="animate-spin" aria-hidden /> : <KeyRound aria-hidden />}
          {busy ? t("reset.saving") : t("reset.save")}
        </Button>
      </FieldGroup>
    </form>
  );
}

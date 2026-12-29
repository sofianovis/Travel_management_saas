"use client";

import { useState } from "react";
import { useForm, type Control, type FieldPath } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "use-intl";
import { KeyRound, Loader2, RefreshCw, ShieldCheck, ShieldOff } from "lucide-react";
import { QrStep, RecoveryCodes } from "@/components/auth/TwoFactorParts";
import { ReadFailed } from "@/components/data/ReadFailed";
import { Section } from "@/components/data/Section";
import { TextField } from "@/components/form/TextField";
import { useSessionUser } from "@/components/shell/SessionContext";
import { Button } from "@/components/ui/button";
import { Dialog, DialogCancel, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useTyped } from "@/components/ui/window-guard";
import { api } from "@/lib/api/client";
import { queryKeys, useApiAction, useInvalidate, useTwoFactorStatus } from "@/lib/api/queries";
import type { TwoFactorSetup } from "@/lib/api/types";
import { businessToday, dayFirst } from "@/lib/format";
import { codeSchema, disableTwoFactorSchema, passwordCheckSchema } from "@/lib/forms/auth";
import { PASSWORD_MAX_LENGTH } from "@/lib/forms/rules";
import { isImpersonating } from "@/lib/session";

/** What a change to two-step sign-in refreshes: the status here, and the activity log. */
const INVALIDATE = [queryKeys.twoFactor, queryKeys.activity];

type OpenDialog = "enable" | "disable" | "renew";

/**
 * Settings > My account: two-step sign-in (phase 1, piece 7). Optional, and
 * recommended to agency owners here only (decided 2026-12-22); mandatory for
 * the platform admin, which the sign-in page enforces.
 */
export function TwoFactorSection() {
  const t = useTranslations("settings.account");
  const reading = useTranslations("common.reading");
  const { data: status, error } = useTwoFactorStatus();
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const close = () => setDialog(null);

  let body;
  if (isImpersonating()) {
    // Support acting as this user must not change how they sign in (the API refuses too).
    body = <p className="text-sm text-muted-foreground">{t("support")}</p>;
  } else if (!status) {
    body = error ? <ReadFailed error={error}>{reading("noData")}</ReadFailed> : <Skeleton className="h-16 w-full" />;
  } else {
    const fewLeft = status.recoveryCodesLeft <= 2;
    body = (
      <>
        <p className={`flex items-center gap-2 font-bold ${status.enabled ? "text-green-700" : "text-muted-foreground"}`}>
          {status.enabled ? <ShieldCheck aria-hidden className="size-5" /> : <ShieldOff aria-hidden className="size-5" />}
          {status.enabled && status.enabledAt
            ? t.rich("twoFactorOn", {
                date: dayFirst(businessToday(new Date(status.enabledAt))),
                // A date reads left to right in Arabic text too, and never breaks across lines.
                day: (chunks) => (
                  <bdi dir="ltr" className="whitespace-nowrap">
                    {chunks}
                  </bdi>
                ),
              })
            : t("twoFactorOff")}
        </p>
        {status.enabled && (
          <p className={`text-sm ${fewLeft ? "font-bold text-amber-700" : "text-muted-foreground"}`}>
            {t("recoveryLeft", { count: status.recoveryCodesLeft })}
          </p>
        )}
        {status.required && <p className="text-sm text-amber-700">{t("twoFactorRequired")}</p>}
        <div className="flex flex-wrap gap-2">
          {status.enabled ? (
            <>
              <Button type="button" variant="outline" onClick={() => setDialog("renew")}>
                <RefreshCw aria-hidden /> {t("newCodes")}
              </Button>
              <Button type="button" variant="outline" onClick={() => setDialog("disable")}>
                <ShieldOff aria-hidden /> {t("turnOff")}
              </Button>
            </>
          ) : (
            <Button type="button" onClick={() => setDialog("enable")}>
              <ShieldCheck aria-hidden /> {t("turnOn")}
            </Button>
          )}
        </div>
      </>
    );
  }

  return (
    <Section title={t("twoFactor")} description={t("twoFactorHelp")}>
      <div className="space-y-4 p-5">{body}</div>
      <Dialog open={dialog !== null} onOpenChange={(open) => !open && close()}>
        <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-md">
          {dialog === "enable" && <Enable onDone={close} />}
          {dialog === "disable" && <Disable onDone={close} />}
          {dialog === "renew" && <Renew onDone={close} />}
        </DialogContent>
      </Dialog>
    </Section>
  );
}

/** Turning it on: the password, then the QR code and the first code, then the recovery codes. */
function Enable({ onDone }: { onDone: () => void }) {
  const t = useTranslations("settings.account");
  const codesText = useTranslations("auth.twoFactor");
  const user = useSessionUser();
  const [setup, setSetup] = useState<TwoFactorSetup | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  // The recovery codes are shown once: only the button under them closes the window.
  useTyped(false, codes !== null);

  if (codes) {
    return (
      <>
        <DialogHeader>
          <DialogTitle>{codesText("codesTitle")}</DialogTitle>
          <DialogDescription>{codesText("codesHelp")}</DialogDescription>
        </DialogHeader>
        <RecoveryCodes codes={codes} email={user.email} onDone={onDone} help={false} />
      </>
    );
  }
  return (
    <>
      <DialogHeader>
        <DialogTitle>{t("enableTitle")}</DialogTitle>
        {/* With the QR code, the steps are written next to it. */}
        <DialogDescription className={setup ? "sr-only" : undefined}>{setup ? t("twoFactorHelp") : t("enableHelp")}</DialogDescription>
      </DialogHeader>
      {setup ? <FirstCode setup={setup} onEnabled={setCodes} /> : <PasswordCheck email={user.email} onSetup={setSetup} />}
    </>
  );
}

function PasswordCheck({ email, onSetup }: { email: string; onSetup: (setup: TwoFactorSetup) => void }) {
  const t = useTranslations("settings.account");
  const run = useApiAction();
  const { control, handleSubmit, formState } = useForm({ resolver: zodResolver(passwordCheckSchema), defaultValues: { password: "" } });
  useTyped(false, formState.isSubmitting);

  const onSubmit = handleSubmit(async (values) => {
    const result = await run(() => api.post<TwoFactorSetup>("/auth/two-factor/setup", values));
    if (result.ok) onSetup(result.data);
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {/* Tells password managers which account the password belongs to. */}
      <input type="email" name="username" value={email} autoComplete="username" readOnly hidden />
      <TextField
        control={control}
        name="password"
        label={t("current")}
        type="password"
        dir="ltr"
        maxLength={PASSWORD_MAX_LENGTH}
        autoComplete="current-password"
        autoFocus
      />
      <Footer busy={formState.isSubmitting} label={t("continue")} />
    </form>
  );
}

function FirstCode({ setup, onEnabled }: { setup: TwoFactorSetup; onEnabled: (codes: string[]) => void }) {
  const t = useTranslations("settings.account");
  const tf = useTranslations("auth.twoFactor");
  const run = useApiAction();
  const invalidate = useInvalidate();
  const { control, handleSubmit, formState } = useForm({ resolver: zodResolver(codeSchema), defaultValues: { code: "" } });
  useTyped(false, formState.isSubmitting);

  const onSubmit = handleSubmit(async (values) => {
    const result = await run(() => api.post<{ recoveryCodes: string[] }>("/auth/two-factor/enable", values), { success: t("enabled") });
    if (!result.ok) return;
    void invalidate(...INVALIDATE);
    onEnabled(result.data.recoveryCodes);
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <QrStep setup={setup} />
      <CodeField control={control} label={tf("firstCode")} numeric />
      <Footer busy={formState.isSubmitting} label={t("turnOn")} />
    </form>
  );
}

/** Turning it off: the password and a code. */
function Disable({ onDone }: { onDone: () => void }) {
  const t = useTranslations("settings.account");
  const user = useSessionUser();
  const run = useApiAction();
  const { control, handleSubmit, formState } = useForm({ resolver: zodResolver(disableTwoFactorSchema), defaultValues: { password: "", code: "" } });
  useTyped(false, formState.isSubmitting);

  const onSubmit = handleSubmit(async (values) => {
    const result = await run(() => api.post("/auth/two-factor/disable", values), { success: t("disabled"), invalidate: INVALIDATE });
    if (result.ok) onDone();
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>{t("disableTitle")}</DialogTitle>
        <DialogDescription>{t("disableHelp")}</DialogDescription>
      </DialogHeader>
      <input type="email" name="username" value={user.email} autoComplete="username" readOnly hidden />
      <TextField
        control={control}
        name="password"
        label={t("current")}
        type="password"
        dir="ltr"
        maxLength={PASSWORD_MAX_LENGTH}
        autoComplete="current-password"
        autoFocus
      />
      <CodeField control={control} label={t("codeFromApp")} />
      <Footer busy={formState.isSubmitting} label={t("turnOff")} destructive />
    </form>
  );
}

/** Ten new recovery codes, after a code from the app. */
function Renew({ onDone }: { onDone: () => void }) {
  const t = useTranslations("settings.account");
  const tf = useTranslations("auth.twoFactor");
  const user = useSessionUser();
  const run = useApiAction();
  const [codes, setCodes] = useState<string[] | null>(null);
  const { control, handleSubmit, formState } = useForm({ resolver: zodResolver(codeSchema), defaultValues: { code: "" } });
  // As above.
  useTyped(false, formState.isSubmitting || codes !== null);

  const onSubmit = handleSubmit(async (values) => {
    const result = await run(() => api.post<{ recoveryCodes: string[] }>("/auth/two-factor/recovery-codes", values), { invalidate: INVALIDATE });
    if (result.ok) setCodes(result.data.recoveryCodes);
  });

  if (codes) {
    return (
      <>
        <DialogHeader>
          <DialogTitle>{tf("codesTitle")}</DialogTitle>
          <DialogDescription>{tf("codesHelp")}</DialogDescription>
        </DialogHeader>
        <RecoveryCodes codes={codes} email={user.email} onDone={onDone} help={false} />
      </>
    );
  }
  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>{t("renewTitle")}</DialogTitle>
        <DialogDescription>{t("renewHelp")}</DialogDescription>
      </DialogHeader>
      <CodeField control={control} label={tf("code")} numeric />
      <Footer busy={formState.isSubmitting} label={t("renew")} />
    </form>
  );
}

/** A code from the phone app (6 digits) or, where accepted, a recovery code. */
function CodeField<T extends { code: string }>({ control, label, numeric = false }: { control: Control<T>; label: string; numeric?: boolean }) {
  return (
    <TextField
      control={control}
      name={"code" as FieldPath<T>}
      label={label}
      icon={KeyRound}
      autoComplete="one-time-code"
      // Recovery codes have letters: a digits-only keyboard only where they are not accepted.
      inputMode={numeric ? "numeric" : "text"}
      maxLength={20}
      dir="ltr"
    />
  );
}

function Footer({ busy, label, destructive = false }: { busy: boolean; label: string; destructive?: boolean }) {
  const common = useTranslations("common");
  return (
    <DialogFooter>
      {/* Waits while the request runs: its answer may hold the codes shown once. */}
      <DialogCancel>{common("back")}</DialogCancel>
      <Button type="submit" variant={destructive ? "destructive" : "default"} disabled={busy}>
        {busy && <Loader2 className="animate-spin" aria-hidden />} {label}
      </Button>
    </DialogFooter>
  );
}

"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { Check, X } from "lucide-react";
import { useTranslations } from "use-intl";
import type { Entry } from "@/components/entries/entries";
import { EntryWindows } from "@/components/entries/EntryWindows";
import { useSessionUser } from "@/components/shell/SessionContext";
import { Button } from "@/components/ui/button";
import { MAIN_ID } from "@/components/ui/use-return-focus";
import { api } from "@/lib/api/client";
import { queryKeys, useAgencySettings, useApiAction, useFirstSteps } from "@/lib/api/queries";
import type { FirstSteps as Steps } from "@/lib/api/types";
import { cn } from "cn";

/** In the order a new agency needs them. */
const STEPS = ["logo", "branch", "staff", "customer", "booking"] as const satisfies ReadonlyArray<keyof Steps>;

/**
 * Where a new agency starts: five steps, each ticked by the records themselves.
 * For its admins, who alone may do the first three, until they put the list away.
 */
export function FirstSteps() {
  const [entry, setEntry] = useState<Entry | null>(null);
  const { data: settings } = useAgencySettings();
  if (useSessionUser().role !== "admin") return null;
  return (
    <>
      {settings?.firstStepsHidden === false && <StepList onEntry={setEntry} />}
      {/* Apart from the list: when it goes (hidden, here or by a colleague), what is being typed stays. */}
      <EntryWindows entry={entry} onClose={() => setEntry(null)} />
    </>
  );
}

function StepList({ onEntry }: { onEntry: (entry: Entry) => void }) {
  const t = useTranslations("dashboard.firstSteps");
  const { data: done } = useFirstSteps();
  const run = useApiAction();
  const [hiding, setHiding] = useState(false);
  const count = done && STEPS.filter((step) => done[step]).length;

  // A step just finished takes its button away: whoever was on it goes to the title, not to the top of the page.
  const title = useRef<HTMLHeadingElement>(null);
  const before = useRef(count);
  useEffect(() => {
    if (before.current !== undefined && before.current !== count && document.activeElement === document.body) title.current?.focus();
    before.current = count;
  }, [count]);

  if (!done || count === undefined) return null;
  const next = STEPS.find((step) => !done[step]);

  const hide = async () => {
    if (hiding) return;
    setHiding(true);
    const result = await run(() => api.post("/settings/first-steps/hide"), { invalidate: [queryKeys.settings], success: next && t("hidden") });
    // Saved: a second press does nothing until the list goes.
    if (result.ok) document.getElementById(MAIN_ID)?.focus({ preventScroll: true });
    else setHiding(false);
  };

  const actions: Record<keyof Steps, (main: boolean) => ReactNode> = {
    logo: (main) => <StepLink href="/settings" main={main} text={t("logo.action")} />,
    branch: (main) => <StepLink href="/settings?tab=branches" main={main} text={t("branch.action")} />,
    staff: (main) => <StepLink href="/settings?tab=staff" main={main} text={t("staff.action")} />,
    customer: (main) => (
      <>
        <Button size="sm" variant={main ? "default" : "outline"} onClick={() => onEntry("customer")}>
          {t("customer.action")}
        </Button>
        <StepLink href="/customers/import" text={t("customer.import")} />
      </>
    ),
    booking: (main) => (
      <>
        <Button size="sm" variant={main ? "default" : "outline"} onClick={() => onEntry("booking")}>
          {t("booking.action")}
        </Button>
        <StepLink href="/hajj-umrah" text={t("booking.umrah")} />
      </>
    ),
  };

  return (
    <section aria-label={t("title")} className="mb-6 rounded-2xl border border-gray-100 bg-card shadow-sm">
      <div className="flex items-start justify-between gap-3 px-4 pt-4 md:px-6 md:pt-5">
        <div>
          <h2 ref={title} tabIndex={-1} className="text-lg font-bold text-gray-900 outline-none">
            {next ? t("title") : t("finished")}
          </h2>
          <p className="text-sm text-gray-600">{next ? t("progress", { done: count, total: STEPS.length }) : t("finishedHelp")}</p>
        </div>
        <Button variant="ghost" size="sm" aria-disabled={hiding} onClick={() => void hide()} className="shrink-0 text-gray-600 max-md:h-10">
          <X aria-hidden /> {next ? t("hide") : t("close")}
        </Button>
      </div>
      <ol className="divide-y divide-gray-100 px-4 py-2 md:px-6">
        {STEPS.map((step, i) => (
          <li key={step} className="flex items-start gap-3 py-3">
            <span
              className={cn(
                "flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-bold",
                done[step] ? "bg-green-100 text-green-700" : step === next ? "bg-gray-800 text-white" : "bg-gray-100 text-gray-700",
              )}
            >
              {done[step] ? <Check aria-hidden className="size-4" /> : i + 1}
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <div className="min-w-0 pt-0.5">
                <p className={cn("font-bold", done[step] ? "text-gray-600" : "text-gray-900")}>
                  {t(`${step}.title`)} {done[step] && <span className="sr-only">({t("done")})</span>}
                </p>
                {!done[step] && <p className="text-sm text-gray-600">{t(`${step}.help`)}</p>}
              </div>
              {!done[step] && (
                <div className="flex shrink-0 flex-wrap items-center gap-2 max-md:[&_[data-size=sm]]:h-10 max-md:[&_[data-size=sm]]:px-4">
                  {actions[step](step === next)}
                </div>
              )}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** `main`: the step to do now, on the red button; a second way to do a step has no frame. */
function StepLink({ href, text, main }: { href: string; text: string; main?: boolean }) {
  return (
    <Button asChild size="sm" variant={main ? "default" : main === false ? "outline" : "ghost"}>
      <Link href={href}>{text}</Link>
    </Button>
  );
}

"use client";

import { Section } from "@/components/data/Section";
import { LeaveGuard } from "@/components/form/LeaveGuard";
import { useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "use-intl";
import { Controller, FormProvider, useForm, type Control, type FieldErrors } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Save } from "lucide-react";
import { ReadFailed } from "@/components/data/ReadFailed";
import { SelectField } from "@/components/form/SelectField";
import { TextAreaField } from "@/components/form/TextAreaField";
import { TextField } from "@/components/form/TextField";
import { TermsFields } from "@/components/umrah/TermsFields";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FieldGroup } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "@/lib/api/client";
import { queryKeys, useAgencySettings, useApiAction } from "@/lib/api/queries";
import type { AgencySettings } from "@/lib/api/types";
import {
  CANCELLATION_BASES,
  CANCELLATION_CLAIMS,
  CASH_RULES,
  MAHRAM_RULES,
  FOLLOW_UP_STEPS,
  LICENCE_CATEGORIES,
  PILGRIM_DOCUMENTS,
} from "@/lib/api/values";
import { AGENCY_PARTS, partsWith, type AgencyPart } from "@/lib/forms/agency-parts";
import { agencySchema, toAgencyValues, type AgencyFormValues } from "@/lib/forms/settings";
import { toTermsPayload } from "@/lib/forms/umrah-terms";
import { useOptions } from "@/lib/i18n/use-options";
import { EXPIRY_NOTICE_DAYS } from "@/lib/licence";
import { oneOf, replaceQuery } from "@/lib/list-params";
import { cn } from "cn";
import { LogoField } from "./LogoField";

/** The agency's details, printed on receipts and contracts. */
export function AgencyPanel() {
  const { data, isError } = useAgencySettings();
  if (!data && isError) return <ReadFailed />;
  if (!data) return <Skeleton className="h-96 w-full rounded-2xl" />;
  return <AgencyForm settings={data} />;
}

const GRID = "grid grid-cols-1 items-start gap-4 p-5 md:grid-cols-2";
/** Licence on one row, insurance on the next. */
const GRID3 = "grid grid-cols-1 items-start gap-4 p-5 md:grid-cols-3";

const PANEL = "space-y-5 data-[state=inactive]:hidden";

/** Beside the name of a part: something there is changed, or refused. */
const Dot = ({ className, text }: { className: string; text: string }) => (
  <span className={cn("size-2 rounded-full", className)}>
    <span className="sr-only">({text})</span>
  </span>
);

function AgencyForm({ settings }: { settings: AgencySettings }) {
  const t = useTranslations("settings.agency");
  const labels = useTranslations("labels");
  const newTerms = t("newTerms");
  const options = useOptions();
  const run = useApiAction();
  const form = useForm<AgencyFormValues>({
    resolver: zodResolver(agencySchema),
    defaultValues: toAgencyValues(settings),
    mode: "onTouched",
    // Only what is on the screen can take the keyboard: showRefused sees to it.
    shouldFocusError: false,
  });
  const { control, handleSubmit, formState, reset } = form;
  const { dirtyFields, errors, isDirty, isSubmitting, submitCount } = formState;

  // The open part is in the address, so a reload or a link shows the same one.
  const part = oneOf(useSearchParams().get("section"), AGENCY_PARTS, "identity");
  const open = (next: AgencyPart) => replaceQuery(next === "identity" ? {} : { section: next });
  const changed = partsWith(Object.keys(dirtyFields));
  const wrong = partsWith(Object.keys(errors));

  // After a refused save, the first wrong field gets the keyboard, once its part is on the screen.
  const element = useRef<HTMLFormElement>(null);
  const findWrong = useRef(false);
  useEffect(() => {
    if (!findWrong.current) return;
    // ":scope": the page's own tab, around the form, is an active panel too.
    const field = element.current?.querySelector<HTMLElement>(":scope [role=tabpanel][data-state=active] [aria-invalid=true]");
    if (!field) return;
    findWrong.current = false;
    field.focus();
  }, [part, submitCount]);

  const save = async (values: AgencyFormValues) => {
    // Only what changed, so two admins editing different fields don't undo each other.
    const body = { ...values, umrahTerms: toTermsPayload(values.umrahTerms), monthlyTarget: values.monthlyTarget.trim() || "0" };
    const sent = Object.fromEntries(Object.entries(body).filter(([key]) => dirtyFields[key as keyof AgencyFormValues]));
    const result = await run(() => api.patch<AgencySettings>("/settings", sent), {
      success: t("saved"),
      invalidate: [queryKeys.settings, queryKeys.activity],
    });
    if (result.ok) reset(toAgencyValues(result.data));
  };

  const showRefused = (refused: FieldErrors<AgencyFormValues>) => {
    const parts = partsWith(Object.keys(refused));
    findWrong.current = parts.length > 0;
    if (parts.length > 0 && !parts.includes(part)) open(parts[0]);
  };

  return (
    <form ref={element} onSubmit={(event) => void handleSubmit(save, showRefused)(event)} noValidate className="space-y-5">
      <LeaveGuard active={isDirty} />
      <Tabs value={part} onValueChange={(next) => open(next as AgencyPart)} className="gap-4">
        <TabsList aria-label={t("parts.label")} className="h-auto! w-full flex-wrap justify-start gap-1 rounded-xl border bg-card p-1">
          {AGENCY_PARTS.map((name) => (
            <TabsTrigger
              key={name}
              value={name}
              className="h-9 flex-none px-3 data-active:bg-gray-800 data-active:text-white data-active:hover:text-white"
            >
              {t(`parts.${name}`)}
              {wrong.includes(name) ? (
                <Dot className="bg-red-600" text={t("parts.wrong")} />
              ) : (
                changed.includes(name) && <Dot className="bg-amber-500" text={t("parts.changed")} />
              )}
            </TabsTrigger>
          ))}
        </TabsList>

        {/* All of them stay mounted: changing part loses nothing typed, and one button saves everything. */}
        <TabsContent value="identity" forceMount className={PANEL}>
          <Section title={t("basics")} description={t("basicsHelp")}>
            <div className="grid grid-cols-1 items-start gap-5 p-5 lg:grid-cols-3">
              <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 lg:col-span-2">
                <TextField control={control} name="agencyName" required label={t("name")} maxLength={120} />
                <TextField control={control} name="phone" label={t("phone")} type="tel" dir="ltr" maxLength={20} />
                <TextField control={control} name="email" label={t("email")} type="email" dir="ltr" maxLength={254} />
                <TextField control={control} name="address" label={t("address")} maxLength={300} />
              </div>
              <LogoField control={control} />
            </div>
          </Section>

          <Section title={t("contact")} description={t("contactHelp")}>
            <div className={GRID}>
              <TextField control={control} name="whatsapp" label={t("whatsapp")} type="tel" dir="ltr" placeholder="+213..." maxLength={20} />
              <TextField control={control} name="workingHours" label={t("hours")} placeholder={t("hoursHint")} maxLength={200} />
              <TextField
                control={control}
                name="facebookUrl"
                label={t("facebook")}
                type="url"
                dir="ltr"
                placeholder="https://facebook.com/..."
                maxLength={300}
              />
              <TextField
                control={control}
                name="instagramUrl"
                label={t("instagram")}
                type="url"
                dir="ltr"
                placeholder="https://instagram.com/..."
                maxLength={300}
              />
            </div>
          </Section>

          <Section title={t("registration")} description={t("registrationHelp")}>
            <div className={GRID}>
              <TextField control={control} name="rc" label={t("rc")} dir="ltr" maxLength={50} />
              <TextField control={control} name="nif" label={t("nif")} dir="ltr" maxLength={50} />
              <TextField control={control} name="nis" label={t("nis")} dir="ltr" maxLength={50} />
              <TextField control={control} name="nai" label={t("nai")} dir="ltr" maxLength={50} />
            </div>
          </Section>
        </TabsContent>
        <TabsContent value="licence" forceMount className={PANEL}>
          <Section title={t("licence")} description={t("licenceHelp", { days: String(EXPIRY_NOTICE_DAYS) })}>
            <div className={GRID3}>
              <TextField control={control} name="licenceNumber" label={t("licenceNumber")} dir="ltr" maxLength={50} />
              <SelectField
                control={control}
                name="licenceCategory"
                label={t("licenceCategory")}
                emptyLabel={t("notSet")}
                options={LICENCE_CATEGORIES.map((value) => ({ value, label: labels(`licenceCategory.${value}`) }))}
              />
              <TextField control={control} name="licenceExpiry" label={t("licenceExpiry")} type="date" />
              <TextField control={control} name="insuranceCompany" label={t("insuranceCompany")} maxLength={120} />
              <TextField control={control} name="insurancePolicy" label={t("insurancePolicy")} dir="ltr" maxLength={50} />
              <TextField control={control} name="insuranceExpiry" label={t("insuranceExpiry")} type="date" />
            </div>
          </Section>
        </TabsContent>
        <TabsContent value="money" forceMount className={PANEL}>
          <Section title={t("bank")} description={t("bankHelp")}>
            <div className={GRID}>
              <TextField control={control} name="bankName" label={t("bankName")} placeholder={t("bankHint")} maxLength={120} />
              <TextField control={control} name="rib" label={t("rib")} dir="ltr" inputMode="numeric" maxLength={30} description={t("ribHelp")} />
              <TextField control={control} name="monthlyTarget" label={t("target")} amount="words" description={t("targetHelp")} />
            </div>
          </Section>

          <Section title={t("till")} description={t("tillHelp")}>
            <div className={GRID}>
              <SelectField
                control={control}
                name="cashWithoutTill"
                label={t("cashWithoutTill")}
                options={options("cashRule", CASH_RULES)}
                description={t("cashWithoutTillHelp")}
              />
            </div>
          </Section>
        </TabsContent>
        <TabsContent value="terms" forceMount className={PANEL}>
          <Section title={t("terms")} description={t("termsHelp")}>
            <div className="space-y-4 p-5">
              <TextAreaField control={control} name="bookingTerms" label={t("bookingTerms")} maxLength={3000} className="min-h-28" />
              <TextAreaField control={control} name="cancellationPolicy" label={t("cancellation")} maxLength={3000} className="min-h-28" />
            </div>
          </Section>
        </TabsContent>
        <TabsContent value="umrah" forceMount className={PANEL}>
          <Section title={t("umrah")} description={t("umrahHelp")}>
            <div className={GRID}>
              <SelectField
                control={control}
                name="cancellationBase"
                label={t("cancellationBase")}
                options={options("cancellationBase", CANCELLATION_BASES)}
                description={t("cancellationBaseHelp")}
              />
              <SelectField
                control={control}
                name="cancellationClaim"
                label={t("cancellationClaim")}
                options={options("cancellationClaim", CANCELLATION_CLAIMS)}
                description={t("cancellationClaimHelp")}
              />
              <SelectField
                control={control}
                name="mahramRule"
                label={t("mahramRule")}
                options={options("mahramRule", MAHRAM_RULES)}
                description={t("mahramRuleHelp")}
              />
              <TextField
                control={control}
                name="childAgeLimit"
                required
                label={t("childAge")}
                dir="ltr"
                inputMode="numeric"
                description={t("childAgeHelp")}
              />
            </div>
            <DocumentsField control={control} />
            <StepsField control={control} />
            <div role="group" aria-label={newTerms} className="border-t p-5">
              <h3 className="mb-4 text-sm font-bold text-gray-800">{newTerms}</h3>
              <FieldGroup>
                <FormProvider {...form}>
                  <TermsFields />
                </FormProvider>
              </FieldGroup>
            </div>
          </Section>
        </TabsContent>
      </Tabs>

      <div className="sticky bottom-(--bottom-bar) z-10 flex flex-wrap items-center justify-end gap-3 rounded-2xl border border-gray-100 bg-card/95 p-4 shadow-sm backdrop-blur">
        {isDirty && <p className="text-sm text-muted-foreground">{t("unsaved")}</p>}
        {isDirty && (
          <Button type="button" variant="outline" disabled={isSubmitting} onClick={() => reset()}>
            {t("undo")}
          </Button>
        )}
        <Button type="submit" disabled={!isDirty || isSubmitting}>
          {isSubmitting ? <Loader2 className="animate-spin" aria-hidden /> : <Save aria-hidden />} {t("save")}
        </Button>
      </div>
    </form>
  );
}

/** What a pilgrim's file must hold to be complete. Nothing ticked: files are not followed. */
function DocumentsField({ control }: { control: Control<AgencyFormValues> }) {
  const t = useTranslations("settings.agency.documents");
  const label = useTranslations("labels.pilgrimDocument");
  return (
    <ChecklistField
      control={control}
      name="pilgrimDocuments"
      title={t("title")}
      help={t("help")}
      values={PILGRIM_DOCUMENTS}
      label={label}
      hints={{ contract: t("contract"), vaccine_scan: t("vaccineScan"), parental_consent: t("parentalConsent") }}
    />
  );
}

/** The steps followed for each pilgrim. Nothing ticked: programmes have no follow-up. */
function StepsField({ control }: { control: Control<AgencyFormValues> }) {
  const t = useTranslations("settings.agency.steps");
  const label = useTranslations("labels.followUpStep");
  return (
    <ChecklistField
      control={control}
      name="followUpSteps"
      title={t("title")}
      help={t("help")}
      values={FOLLOW_UP_STEPS}
      label={label}
      hints={{ onpo: t("onpo"), insurance: t("insurance"), nusuk: t("nusuk") }}
    />
  );
}

/** Some, all or none of a fixed list. */
function ChecklistField<T extends string>({
  control,
  name,
  title,
  help,
  values,
  label,
  hints,
}: {
  control: Control<AgencyFormValues>;
  name: "pilgrimDocuments" | "followUpSteps";
  title: string;
  help: string;
  values: readonly T[];
  label: (value: T) => string;
  hints: Partial<Record<T, string>>;
}) {
  return (
    <div role="group" aria-label={title} className="border-t p-5">
      <h3 className="text-sm font-bold text-gray-800">{title}</h3>
      <p className="mt-1 mb-4 text-sm text-muted-foreground">{help}</p>
      <Controller
        control={control}
        name={name}
        render={({ field }) => {
          const chosen: readonly string[] = field.value;
          return (
            <div className="grid gap-3 md:grid-cols-2">
              {values.map((value) => (
                <label key={value} className="flex cursor-pointer items-start gap-2.5 text-sm">
                  <Checkbox
                    className="mt-0.5"
                    checked={chosen.includes(value)}
                    // Kept in the order of the list, so an unchanged choice compares equal.
                    onCheckedChange={(on) => field.onChange(values.filter((v) => (v === value ? on === true : chosen.includes(v))))}
                  />
                  <span>
                    {label(value)}
                    {hints[value] && <span className="block text-xs text-muted-foreground">{hints[value]}</span>}
                  </span>
                </label>
              ))}
            </div>
          );
        }}
      />
    </div>
  );
}

"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { useForm, useWatch, type FieldErrors, type UseFormReturn } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Activity, CheckCircle, IdCard, Loader2, Paperclip, Trash2, User, Users2 } from "lucide-react";
import { useTranslations } from "use-intl";
import { Latest } from "@/components/form/Latest";
import { SelectField } from "@/components/form/SelectField";
import { TextField } from "@/components/form/TextField";
import { useCan } from "@/components/shell/SessionContext";
import { Button } from "@/components/ui/button";
import { Dialog, DialogCancel, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FieldGroup, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LoseTextDialog, useTyped } from "@/components/ui/window-guard";
import { api } from "@/lib/api/client";
import { queryKeys, useAgencySettings, useApiAction, useCustomer } from "@/lib/api/queries";
import type { Customer, CustomerDetail } from "@/lib/api/types";
import { CUSTOMER_TYPES, GENDERS } from "@/lib/api/values";
import {
  BLACKLIST_TAG,
  CUSTOMER_TAGS,
  customerSchema,
  emptyCustomer,
  needsPhone,
  toCustomerFormValues,
  toCustomerPayload,
  TOGETHER,
  type CustomerFormValues,
} from "@/lib/forms/customer";
import { businessToday } from "@/lib/format";
import { useOptions } from "@/lib/i18n/use-options";
import { useStoredLabels } from "@/lib/i18n/use-stored-labels";
import { editOf } from "@/lib/saving/edit";
import type { Save } from "@/lib/saving/save";
import { DEFAULT_CHILD_AGE_LIMIT } from "@/lib/umrah/travellers";
import { newId } from "@/lib/uuid";
import { cn } from "cn";
import { DayTime } from "@/components/data/Day";
import { CustomerFamilyPanel } from "./CustomerFamilyPanel";
import { CustomerFilesPanel } from "./CustomerFilesPanel";
import { DuplicateWarning, SimilarWarning, type DocumentHolder } from "./DuplicateWarning";
import { PassportReader } from "./PassportReader";
import { PassportRenewal } from "./PassportRenewal";
import { PILGRIM_FIELDS, PilgrimPanel } from "./PilgrimPanel";
import { useCustomerFieldNames } from "./use-customer-field-names";
import { useCustomerFiles } from "./use-customer-files";
import { usePassportReader } from "./use-passport-reader";

export type CustomerFormTarget = { kind: "create" } | { kind: "edit"; customer: Customer; tab?: Tab };
type Tab = "profile" | "pilgrim" | "files" | "family" | "notes";

/**
 * Creates or edits a customer. Family links save at once; everything else on "save".
 * `onOpenCustomer` shows another customer's file, offered when the passport or
 * national number typed is already theirs, or when they look like the same
 * person.
 */
export function CustomerFormDialog({
  target,
  onClose,
  onOpenCustomer,
}: {
  target: CustomerFormTarget | null;
  onClose: () => void;
  onOpenCustomer: (id: string) => void;
}) {
  const t = useTranslations("customers");
  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      {/* Fixed height, so the dialog does not jump between tabs; a click outside must not discard typed data. */}
      <DialogContent className="flex h-[92dvh] max-h-[860px] flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl">
        {/* Keyed so every opening starts from that customer's saved values. */}
        {target?.kind === "edit" && (
          <Latest
            key={target.customer.id}
            title={t("form.edit", { name: target.customer.name })}
            read={() => api.get<CustomerDetail>(`/customers/${target.customer.id}`)}
          >
            {(customer) => <CustomerForm target={{ ...target, customer }} onDone={onClose} onOpenCustomer={onOpenCustomer} />}
          </Latest>
        )}
        {target?.kind === "create" && <CustomerForm target={target} onDone={onClose} onOpenCustomer={onOpenCustomer} />}
      </DialogContent>
    </Dialog>
  );
}

const UPPER = (value: string) => value.toUpperCase();

/** A whole name to look for; "" while one of its parts is missing: a first name alone looks like many people. */
const bothParts = (first: string, last: string) => (first.trim() && last.trim() ? `${first} ${last}`.trim() : "");

/** Fields per tab, to open the tab holding the first error after a refused submit. */
const FILES_FIELDS = new Set(["photoFileId", "passportFileId", "meningitisFileId"]);
const tabOf = (field: string): Tab =>
  field === "followUps" ? "notes" : FILES_FIELDS.has(field) ? "files" : PILGRIM_FIELDS.has(field) ? "pilgrim" : "profile";

function CustomerForm({ target, onDone, onOpenCustomer }: { target: CustomerFormTarget; onDone: () => void; onOpenCustomer: (id: string) => void }) {
  const t = useTranslations("customers");
  const common = useTranslations("common");
  const labels = useTranslations("labels");
  const options = useOptions();
  const stored = useStoredLabels();
  const editing = target.kind === "edit" ? target.customer : null;
  const [tab, setTab] = useState<Tab>(target.kind === "edit" ? (target.tab ?? "profile") : "profile");
  // A company's travel fields are hidden, except once one of their dates has blocked a save: the reason must be seen.
  const [travelToFix, setTravelToFix] = useState(false);
  const run = useApiAction();
  const names = useCustomerFieldNames();
  // Fresh copy for the family panel: links change familyId outside this form.
  const { data: fresh } = useCustomer(editing?.id ?? null);

  const childAgeLimit = useAgencySettings().data?.childAgeLimit ?? DEFAULT_CHILD_AGE_LIMIT;
  /** The follow-up note in its box, not added to the list yet. */
  const [note, setNote] = useState("");

  const starting = editing ? toCustomerFormValues(editing) : { ...emptyCustomer, nationality: labels("nationality.algerian") };
  const form = useForm({
    resolver: zodResolver(customerSchema(childAgeLimit)),
    defaultValues: starting,
    mode: "onTouched",
  });
  const { control } = form;
  const files = useCustomerFiles(form, editing);
  const reader = usePassportReader(form, files, starting, !editing);
  const uploading = files.uploading !== null || reader.reading;
  const typed = form.formState.isDirty || note.trim() !== "" || uploading;
  useTyped(typed, form.formState.isSubmitting);
  /** The file that already has these numbers, to open in place of this one: asks first. */
  const [opening, setOpening] = useState<string | null>(null);
  const type = useWatch({ control, name: "type" });
  const can = useCan();
  const tags = useWatch({ control, name: "tags" });
  const passportNumber = useWatch({ control, name: "passport" });
  const nin = useWatch({ control, name: "nin" });
  const [firstName, lastName, firstNameLatin, lastNameLatin, phone, dateOfBirth] = useWatch({
    control,
    name: ["firstName", "lastName", "firstNameLatin", "lastNameLatin", "phone", "dateOfBirth"],
  });
  const phoneNeeded = needsPhone(dateOfBirth, childAgeLimit);
  // "Phone required" goes away once the birth date says it is a child.
  const checkPhoneAgain = useEffectEvent(() => form.getFieldState("phone").error && void form.trigger("phone"));
  useEffect(() => void checkPhoneAgain(), [phoneNeeded]);

  const toggleTag = (tag: string) =>
    form.setValue("tags", tags.includes(tag) ? tags.filter((t) => t !== tag) : [...tags, tag], { shouldDirty: true });

  const onInvalid = (errors: FieldErrors<CustomerFormValues>) => {
    if (errors.dateOfBirth || errors.passportIssue || errors.passportExpiry || errors.passportExpected) setTravelToFix(true);
    setTab(tabOf(Object.keys(errors)[0]));
    toast.error(t("form.fixFields"));
  };

  const onSubmit = form.handleSubmit(async (values) => {
    if (uploading) {
      toast.warning(t("form.waitUpload"));
      return;
    }
    // A note left in its box was meant to be kept.
    const payload = toCustomerPayload({ ...values, followUps: withNote(note, values.followUps) });
    const send = (save: Save) =>
      editing
        ? save.edit(`/customers/${editing.id}`, editOf(toCustomerPayload(toCustomerFormValues(editing)), payload, editing, TOGETHER), names)
        : save.post("/customers", payload);
    const result = await run(send, {
      success: editing ? t("form.saved") : t("form.created"),
      // The lists of pilgrims show what is on their customer files.
      // Their account too: its receipts carry their name.
      invalidate: [queryKeys.customers, queryKeys.umrah, queryKeys.bookings, queryKeys.finance],
      fallback: t("form.saveFailed"),
    });
    // On a refusal the dialog stays open with what was typed.
    if (result.over) onDone();
  }, onInvalid);

  /** The file that already exists, in place of this one. */
  const openInstead = ({ id }: DocumentHolder) => (typed ? setOpening(id) : onOpenCustomer(id));

  // Beside the passport's result while it is shown, else under the numbers.
  const duplicateWarning = (
    <DuplicateWarning passport={passportNumber} nin={nin} except={editing?.id ?? null} actionLabel={t("duplicate.open")} onAction={openInstead} />
  );

  return (
    <form onSubmit={onSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
      <LoseTextDialog open={opening !== null} onStay={() => setOpening(null)} onLeave={() => opening && onOpenCustomer(opening)} />
      <Tabs value={tab} onValueChange={(value) => setTab(value as Tab)} className="flex min-h-0 flex-1 flex-col gap-0">
        <DialogHeader className="shrink-0 border-b bg-muted/50 p-6 pb-0">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3 pe-8">
            <div>
              <DialogTitle className="text-xl font-bold">{editing ? t("form.edit", { name: editing.name }) : t("form.create")}</DialogTitle>
              <DialogDescription className="mt-1 text-xs">{t("form.description")}</DialogDescription>
            </div>
            <div className="flex flex-wrap gap-2" role="group" aria-label={t("form.tags")}>
              {CUSTOMER_TAGS.map((tag) => {
                const on = tags.includes(tag);
                // Anyone puts a customer on the blacklist; taking one off it is a right (the API checks it too).
                const locked = tag === BLACKLIST_TAG && !!editing?.tags.includes(tag) && !can("banned.accept");
                return (
                  <button
                    type="button"
                    key={tag}
                    onClick={() => toggleTag(tag)}
                    aria-pressed={on}
                    disabled={locked}
                    title={locked ? t("form.blacklistLocked") : undefined}
                    className={cn(
                      "rounded-full px-3 py-1 text-xs font-bold transition disabled:cursor-not-allowed",
                      on
                        ? tag === BLACKLIST_TAG
                          ? "bg-red-600 text-white"
                          : "bg-gray-800 text-white"
                        : "bg-gray-200 text-gray-600 hover:bg-gray-300",
                    )}
                  >
                    {stored.tag(tag)}
                  </button>
                );
              })}
            </div>
          </div>
          <TabsList variant="line" className="w-full justify-start flex-wrap gap-1 group-data-horizontal/tabs:h-auto">
            <TabsTrigger value="profile">
              <User aria-hidden /> {t("form.tabs.profile")}
            </TabsTrigger>
            {type !== "Corporate" && (
              <TabsTrigger value="pilgrim">
                <IdCard aria-hidden /> {t("form.tabs.pilgrim")}
              </TabsTrigger>
            )}
            <TabsTrigger value="files">
              <Paperclip aria-hidden /> {t("form.tabs.files")}
            </TabsTrigger>
            {editing && (
              <TabsTrigger value="family">
                <Users2 aria-hidden /> {t("form.tabs.family")}
              </TabsTrigger>
            )}
            <TabsTrigger value="notes">
              <Activity aria-hidden /> {t("form.tabs.notes")}
            </TabsTrigger>
          </TabsList>
        </DialogHeader>

        <div className="relative min-h-0 flex-1 overflow-y-auto p-6">
          {/* forceMount keeps every tab's inputs registered, so hidden tabs still validate. */}
          <TabsContent value="profile" forceMount className="data-[state=inactive]:hidden">
            {type !== "Corporate" && (
              <PassportReader control={control} files={files} reader={reader}>
                {duplicateWarning}
              </PassportReader>
            )}
            <FieldGroup>
              <FieldSet>
                <FieldLegend>{t("form.personal")}</FieldLegend>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
                  <SelectField control={control} name="type" label={t("form.type")} options={options("customerType", CUSTOMER_TYPES)} />
                  <TextField control={control} name="firstName" required label={t("form.firstName")} placeholder={t("form.firstNameHint")} />
                  <TextField control={control} name="lastName" required label={t("form.lastName")} placeholder={t("form.lastNameHint")} />
                  <SelectField
                    control={control}
                    name="gender"
                    label={t("form.gender")}
                    options={options("gender", GENDERS)}
                    emptyLabel={t("form.genderUnknown")}
                  />
                  <TextField
                    control={control}
                    name="firstNameLatin"
                    label={t("form.firstNameLatin")}
                    dir="ltr"
                    placeholder="KARIM"
                    normalize={UPPER}
                    className="md:col-span-2"
                  />
                  <TextField
                    control={control}
                    name="lastNameLatin"
                    label={t("form.lastNameLatin")}
                    dir="ltr"
                    placeholder="BENALI"
                    normalize={UPPER}
                    className="md:col-span-2"
                  />
                  <TextField
                    control={control}
                    name="phone"
                    required={phoneNeeded}
                    label={t("form.phone")}
                    type="tel"
                    dir="ltr"
                    placeholder="055..."
                    autoComplete="off"
                    description={phoneNeeded ? undefined : t("form.phoneOfChild")}
                  />
                  {!editing && (
                    <SimilarWarning
                      // Beside what is being typed on a phone, under the whole row on a computer. The grid leaves its own gap.
                      className="col-span-full -mt-4 empty:absolute md:order-last"
                      typed={{
                        name: bothParts(firstName, lastName),
                        nameLatin: bothParts(firstNameLatin, lastNameLatin),
                        phone: phone.trim(),
                        dateOfBirth,
                        passport: passportNumber.trim(),
                        nin: nin.trim(),
                      }}
                      actionLabel={t("duplicate.open")}
                      onAction={openInstead}
                    />
                  )}
                  <TextField
                    control={control}
                    name="whatsapp"
                    label={t("form.whatsapp")}
                    type="tel"
                    dir="ltr"
                    placeholder="066..."
                    autoComplete="off"
                  />
                  <TextField
                    control={control}
                    name="email"
                    label={t("form.email")}
                    type="email"
                    dir="ltr"
                    placeholder="email@..."
                    autoComplete="off"
                    className="md:col-span-2"
                  />
                  <TextField
                    control={control}
                    name="address"
                    label={t("form.address")}
                    placeholder={t("form.addressHint")}
                    className="md:col-span-2"
                  />
                  <TextField control={control} name="commune" label={t("form.commune")} />
                  <TextField control={control} name="wilaya" label={t("form.wilaya")} placeholder={t("form.wilayaHint")} />
                </div>
              </FieldSet>

              {(type !== "Corporate" || travelToFix) && (
                <FieldSet>
                  <FieldLegend>{t("form.travel")}</FieldLegend>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
                    <TextField control={control} name="dateOfBirth" label={t("form.birthDate")} type="date" max={businessToday()} />
                    <TextField control={control} name="placeOfBirth" label={t("form.birthPlace")} />
                    <TextField control={control} name="nationality" label={t("form.nationality")} />
                    <TextField control={control} name="nin" label={t("form.nin")} dir="ltr" />
                    <TextField control={control} name="passport" label={t("form.passport")} dir="ltr" placeholder="P..." normalize={UPPER} />
                    <TextField control={control} name="passportIssue" label={t("form.passportIssue")} type="date" />
                    <TextField control={control} name="passportExpiry" label={t("form.passportExpiry")} type="date" />
                  </div>
                  {!reader.result?.reading && duplicateWarning}
                  <PassportRenewal form={form} saved={editing?.passportRenewing ? (editing.passport ?? null) : null} />
                </FieldSet>
              )}
              <TextField control={control} name="notes" label={t("form.notes")} placeholder={t("form.notesHint")} />
            </FieldGroup>
          </TabsContent>

          <TabsContent value="pilgrim" forceMount className="data-[state=inactive]:hidden">
            <PilgrimPanel control={control} />
          </TabsContent>

          <TabsContent value="files" forceMount className="data-[state=inactive]:hidden">
            <CustomerFilesPanel files={files} />
          </TabsContent>

          {editing && (
            <TabsContent value="family">
              <CustomerFamilyPanel customer={fresh ?? editing} />
            </TabsContent>
          )}

          <TabsContent value="notes" forceMount className="data-[state=inactive]:hidden">
            <FollowUps form={form} text={note} onText={setNote} />
          </TabsContent>
        </div>
      </Tabs>

      <DialogFooter className="m-0 shrink-0 border-t bg-card p-4">
        <DialogCancel />
        <Button type="submit" disabled={form.formState.isSubmitting || uploading}>
          {form.formState.isSubmitting ? <Loader2 className="animate-spin" aria-hidden /> : <CheckCircle aria-hidden />}
          {editing ? common("saveChanges") : t("form.submit")}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** The notes with the one being typed first, when there is one. */
const withNote = (text: string, notes: CustomerFormValues["followUps"]): CustomerFormValues["followUps"] =>
  text.trim() ? [{ id: newId(), text: text.trim(), date: new Date().toISOString(), isDone: false }, ...notes] : notes;

/** Follow-up notes; saved with the customer, the one still in its box (`text`) too. */
function FollowUps({ form, text, onText }: { form: UseFormReturn<CustomerFormValues>; text: string; onText: (text: string) => void }) {
  const t = useTranslations("customers.followUps");
  const notes = useWatch({ control: form.control, name: "followUps" });
  const set = (next: CustomerFormValues["followUps"]) => form.setValue("followUps", next, { shouldDirty: true });

  const add = () => {
    if (!text.trim()) return;
    set(withNote(text, notes));
    onText("");
  };

  return (
    <section className="space-y-4">
      <div className="flex gap-2">
        <Input
          value={text}
          onChange={(e) => onText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
          maxLength={1000}
          placeholder={t("placeholder")}
          aria-label={t("label")}
        />
        <Button type="button" variant="secondary" onClick={add}>
          {t("add")}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">{t("help")}</p>
      {notes.length === 0 ? (
        <p className="py-4 text-center text-xs text-gray-500">{t("empty")}</p>
      ) : (
        <ul className="space-y-3">
          {notes.map((note) => (
            <li
              key={note.id}
              className={cn(
                "flex items-start justify-between rounded-xl border p-3",
                note.isDone ? "border-gray-100 bg-gray-50" : "border-blue-100 bg-blue-50/50",
              )}
            >
              <div className="flex items-start gap-3">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-pressed={note.isDone}
                  aria-label={note.isDone ? t("reopen") : t("done")}
                  onClick={() => set(notes.map((n) => (n.id === note.id ? { ...n, isDone: !n.isDone } : n)))}
                  className={note.isDone ? "text-green-700" : "text-gray-500"}
                >
                  <CheckCircle aria-hidden />
                </Button>
                <div>
                  <p className={cn("text-sm", note.isDone ? "text-gray-500 line-through" : "font-medium text-gray-800")}>{note.text}</p>
                  <p className="mt-1 text-xs text-gray-500">
                    <DayTime at={note.date} />
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={t("delete")}
                onClick={() => set(notes.filter((n) => n.id !== note.id))}
                className="hover:text-red-600"
              >
                <Trash2 aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

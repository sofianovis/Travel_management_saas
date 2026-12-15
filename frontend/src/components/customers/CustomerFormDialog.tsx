"use client";

import { useState } from "react";
import { useForm, useWatch, type FieldErrors, type UseFormReturn } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Activity, CheckCircle, Loader2, Paperclip, Trash2, User, Users2 } from "lucide-react";
import { SelectField } from "@/components/form/SelectField";
import { TextField } from "@/components/form/TextField";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FieldGroup, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "@/lib/api/client";
import { queryKeys, useApiAction, useCustomer } from "@/lib/api/queries";
import type { Customer } from "@/lib/api/types";
import { CUSTOMER_TAGS, customerSchema, emptyCustomer, toCustomerFormValues, toCustomerPayload, type CustomerFormValues } from "@/lib/forms/customer";
import { BLOOD_TYPE_OPTIONS, CUSTOMER_TYPE_OPTIONS, GENDER_OPTIONS } from "@/lib/labels";
import { cn } from "cn";
import { CustomerFamilyPanel } from "./CustomerFamilyPanel";
import { CustomerFilesPanel } from "./CustomerFilesPanel";

export type CustomerFormTarget = { kind: "create" } | { kind: "edit"; customer: Customer; tab?: Tab };
type Tab = "profile" | "files" | "family" | "notes";

/** Creates or edits a customer. Family links save at once; everything else on "save". */
export function CustomerFormDialog({ target, onClose }: { target: CustomerFormTarget | null; onClose: () => void }) {
  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      {/* Fixed height, so the dialog does not jump between tabs; a click outside must not discard typed data. */}
      <DialogContent
        onInteractOutside={(e) => e.preventDefault()}
        className="flex h-[92vh] max-h-[860px] flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl"
      >
        {/* Keyed so every opening starts from that customer's saved values. */}
        {target && <CustomerForm key={target.kind === "edit" ? target.customer.id : "new"} target={target} onDone={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

const UPPER = (value: string) => value.toUpperCase();

/** Fields per tab, to open the tab holding the first error after a refused submit. */
const FILES_FIELDS = new Set(["photoFileId", "passportFileId"]);

function CustomerForm({ target, onDone }: { target: CustomerFormTarget; onDone: () => void }) {
  const editing = target.kind === "edit" ? target.customer : null;
  const [tab, setTab] = useState<Tab>(target.kind === "edit" ? (target.tab ?? "profile") : "profile");
  const [uploading, setUploading] = useState(false);
  const run = useApiAction();
  // Fresh copy for the family panel: links change familyId outside this form.
  const { data: fresh } = useCustomer(editing?.id ?? null);

  const form = useForm({
    resolver: zodResolver(customerSchema),
    defaultValues: editing ? toCustomerFormValues(editing) : emptyCustomer,
    mode: "onTouched",
  });
  const { control } = form;
  const type = useWatch({ control, name: "type" });
  const gender = useWatch({ control, name: "gender" });
  const tags = useWatch({ control, name: "tags" });

  const toggleTag = (tag: string) =>
    form.setValue("tags", tags.includes(tag) ? tags.filter((t) => t !== tag) : [...tags, tag], { shouldDirty: true });

  const onInvalid = (errors: FieldErrors<CustomerFormValues>) => {
    const first = Object.keys(errors)[0];
    setTab(first === "followUps" ? "notes" : FILES_FIELDS.has(first) ? "files" : "profile");
    toast.error("يرجى تصحيح الحقول المظللة");
  };

  const onSubmit = form.handleSubmit(async (values) => {
    if (uploading) {
      toast.warning("يرجى الانتظار حتى يكتمل رفع الملف");
      return;
    }
    const payload = toCustomerPayload(values);
    const result = await run(() => (editing ? api.patch(`/customers/${editing.id}`, payload) : api.post("/customers", payload)), {
      success: editing ? "تم حفظ التعديلات" : "تمت إضافة العميل",
      invalidate: [queryKeys.customers],
      fallback: "تعذر حفظ بيانات العميل",
    });
    // On a refusal the dialog stays open with what was typed.
    if (result.ok) onDone();
  }, onInvalid);

  return (
    <form onSubmit={onSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
      <Tabs value={tab} onValueChange={(value) => setTab(value as Tab)} className="flex min-h-0 flex-1 flex-col gap-0">
        <DialogHeader className="shrink-0 border-b bg-muted/50 p-6 pb-0">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3 pe-8">
            <div>
              <DialogTitle className="text-xl font-bold">{editing ? `تعديل ملف ${editing.name}` : "إضافة عميل جديد"}</DialogTitle>
              <DialogDescription className="mt-1 text-xs">بيانات المسافر لتسريع حجز التذاكر واستخراج التأشيرات.</DialogDescription>
            </div>
            <div className="flex flex-wrap gap-2" role="group" aria-label="الوسوم">
              {CUSTOMER_TAGS.map((tag) => {
                const on = tags.includes(tag);
                return (
                  <button
                    type="button"
                    key={tag}
                    onClick={() => toggleTag(tag)}
                    aria-pressed={on}
                    className={cn(
                      "rounded-full px-3 py-1 text-xs font-bold transition",
                      on
                        ? tag.includes("محظور")
                          ? "bg-red-600 text-white"
                          : "bg-primary text-white"
                        : "bg-gray-200 text-gray-600 hover:bg-gray-300",
                    )}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>
          <TabsList variant="line" className="w-full justify-start gap-1 overflow-x-auto overflow-y-hidden pb-1.5 group-data-horizontal/tabs:h-auto">
            <TabsTrigger value="profile">
              <User aria-hidden /> البيانات
            </TabsTrigger>
            <TabsTrigger value="files">
              <Paperclip aria-hidden /> المرفقات
            </TabsTrigger>
            {editing && (
              <TabsTrigger value="family">
                <Users2 aria-hidden /> العائلة
              </TabsTrigger>
            )}
            <TabsTrigger value="notes">
              <Activity aria-hidden /> المتابعة
            </TabsTrigger>
          </TabsList>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto p-6">
          {/* forceMount keeps every tab's inputs registered, so hidden tabs still validate. */}
          <TabsContent value="profile" forceMount className="data-[state=inactive]:hidden">
            <FieldGroup>
              <FieldSet>
                <FieldLegend>البيانات الشخصية والاتصال</FieldLegend>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
                  <SelectField control={control} name="type" label="تصنيف العميل" options={CUSTOMER_TYPE_OPTIONS} />
                  <TextField control={control} name="firstName" label="الاسم (بالعربية)" placeholder="الاسم..." />
                  <TextField control={control} name="lastName" label="اللقب (بالعربية)" placeholder="اللقب..." />
                  <SelectField control={control} name="gender" label="الجنس" options={GENDER_OPTIONS} />
                  <TextField
                    control={control}
                    name="firstNameLatin"
                    label="الاسم باللاتينية"
                    dir="ltr"
                    placeholder="FIRST NAME"
                    normalize={UPPER}
                    className="md:col-span-2"
                  />
                  <TextField
                    control={control}
                    name="lastNameLatin"
                    label="اللقب باللاتينية"
                    dir="ltr"
                    placeholder="LAST NAME"
                    normalize={UPPER}
                    className="md:col-span-2"
                  />
                  <TextField control={control} name="phone" label="رقم الهاتف" type="tel" dir="ltr" placeholder="055..." autoComplete="off" />
                  <TextField
                    control={control}
                    name="whatsapp"
                    label="واتساب / رقم بديل"
                    type="tel"
                    dir="ltr"
                    placeholder="066..."
                    autoComplete="off"
                  />
                  <TextField
                    control={control}
                    name="email"
                    label="البريد الإلكتروني"
                    type="email"
                    dir="ltr"
                    placeholder="email@..."
                    autoComplete="off"
                    className="md:col-span-2"
                  />
                  <TextField control={control} name="address" label="العنوان" placeholder="الشارع، الحي..." className="md:col-span-3" />
                  <TextField control={control} name="wilaya" label="الولاية / المدينة" placeholder="الجزائر العاصمة..." />
                </div>
              </FieldSet>

              {type !== "Corporate" && (
                <>
                  <FieldSet>
                    <FieldLegend>بيانات السفر والجواز</FieldLegend>
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
                      <TextField control={control} name="dateOfBirth" label="تاريخ الميلاد" type="date" />
                      <TextField control={control} name="placeOfBirth" label="مكان الميلاد" />
                      <TextField control={control} name="nationality" label="الجنسية" />
                      <TextField control={control} name="nin" label="رقم الهوية الوطنية (NIN)" dir="ltr" />
                      <TextField control={control} name="passport" label="رقم جواز السفر" dir="ltr" placeholder="P..." normalize={UPPER} />
                      <TextField control={control} name="passportIssue" label="تاريخ إصدار الجواز" type="date" />
                      <TextField control={control} name="passportExpiry" label="تاريخ انتهاء الجواز" type="date" />
                    </div>
                  </FieldSet>

                  <FieldSet className="rounded-xl bg-muted p-4">
                    <FieldLegend>المحرم والحالة الصحية (للعمرة)</FieldLegend>
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                      {gender === "female" && (
                        <>
                          <TextField control={control} name="mahramName" label="اسم المحرم" placeholder="الاسم الكامل للمحرم..." />
                          <TextField control={control} name="mahramRelation" label="صلة القرابة" placeholder="زوج، أب، أخ..." />
                        </>
                      )}
                      <SelectField control={control} name="bloodType" label="الزمرة الدموية" options={BLOOD_TYPE_OPTIONS} emptyLabel="غير محدد" />
                      <TextField
                        control={control}
                        name="healthIssues"
                        label="أمراض مزمنة / احتياجات طبية"
                        placeholder="سكري، ضغط، كرسي متحرك..."
                        className="md:col-span-3"
                      />
                    </div>
                  </FieldSet>
                </>
              )}
              <TextField control={control} name="notes" label="ملاحظات عامة" placeholder="أية ملاحظات أخرى..." />
            </FieldGroup>
          </TabsContent>

          <TabsContent value="files" forceMount className="data-[state=inactive]:hidden">
            <CustomerFilesPanel form={form} initial={editing} onUploadingChange={setUploading} />
          </TabsContent>

          {editing && (
            <TabsContent value="family">
              <CustomerFamilyPanel customer={fresh ?? editing} />
            </TabsContent>
          )}

          <TabsContent value="notes" forceMount className="data-[state=inactive]:hidden">
            <FollowUps form={form} />
          </TabsContent>
        </div>
      </Tabs>

      <DialogFooter className="m-0 shrink-0 border-t bg-card p-4">
        <Button type="button" variant="outline" onClick={onDone}>
          إلغاء
        </Button>
        <Button type="submit" disabled={form.formState.isSubmitting || uploading}>
          {form.formState.isSubmitting ? <Loader2 className="animate-spin" aria-hidden /> : <CheckCircle aria-hidden />}
          {editing ? "حفظ التعديلات" : "إضافة العميل"}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** Follow-up notes; saved with the customer. */
function FollowUps({ form }: { form: UseFormReturn<CustomerFormValues> }) {
  const [text, setText] = useState("");
  const notes = useWatch({ control: form.control, name: "followUps" });
  const set = (next: CustomerFormValues["followUps"]) => form.setValue("followUps", next, { shouldDirty: true });

  const add = () => {
    const value = text.trim();
    if (!value) return;
    set([{ id: crypto.randomUUID(), text: value, date: new Date().toISOString(), isDone: false }, ...notes]);
    setText("");
  };

  return (
    <section className="space-y-4">
      <div className="flex gap-2">
        <Input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
          maxLength={1000}
          placeholder="ملاحظة أو تذكير (مثال: الاتصال الأسبوع القادم لتأكيد الفيزا)..."
          aria-label="ملاحظة جديدة"
        />
        <Button type="button" variant="secondary" onClick={add}>
          إضافة
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">تُحفظ الملاحظات مع العميل عند الضغط على «حفظ».</p>
      {notes.length === 0 ? (
        <p className="py-4 text-center text-xs text-gray-400">لا توجد ملاحظات سابقة.</p>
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
                  aria-label={note.isDone ? "إعادة فتح الملاحظة" : "تمت المتابعة"}
                  onClick={() => set(notes.map((n) => (n.id === note.id ? { ...n, isDone: !n.isDone } : n)))}
                  className={note.isDone ? "text-green-600" : "text-gray-400"}
                >
                  <CheckCircle aria-hidden />
                </Button>
                <div>
                  <p className={cn("text-sm", note.isDone ? "text-gray-500 line-through" : "font-medium text-gray-800")}>{note.text}</p>
                  <p className="mt-1 text-[10px] text-gray-400">{new Date(note.date).toLocaleString("ar-DZ")}</p>
                </div>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="حذف الملاحظة"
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

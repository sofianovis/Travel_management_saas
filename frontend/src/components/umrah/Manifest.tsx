"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { FileText, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api } from "@/lib/api/client";
import { queryKeys, umrahPackageKey, useApiAction } from "@/lib/api/queries";
import type { Pilgrim, UmrahPackageDetail, VisaStatus } from "@/lib/api/types";
import { VISA_STATUSES } from "@/lib/api/values";
import { amountText } from "@/lib/forms/fields";
import { ROOM_TYPE_OPTIONS, VISA_STATUS_LABELS, VISA_STATUS_OPTIONS } from "@/lib/labels";
import { cn } from "cn";
import { UMRAH_KEYS, VISA_STATUS_STYLE } from "./umrah-utils";

type PilgrimChange = Partial<Pick<Pilgrim, "visaStatus" | "visaNumber" | "roomType" | "roomNumber" | "busNumber" | "price">>;

const priceRule = amountText("السعر");

/**
 * The travellers with their visa, room, bus and price, edited in place. Each
 * field is saved when left (or on Enter); a refused value goes back to the
 * stored one, with the API's reason in a toast.
 */
export function Manifest({ pkg, onContract }: { pkg: UmrahPackageDetail; onContract: (pilgrim: Pilgrim) => void }) {
  const client = useQueryClient();
  const run = useApiAction();
  const [query, setQuery] = useState("");
  const [visa, setVisa] = useState<VisaStatus | null>(null);

  const save = async (pilgrim: Pilgrim, change: PilgrimChange): Promise<boolean> => {
    // A price moves the booking's balance and the activity log; the rest only touches this list and customers' trips.
    const keys = "price" in change ? UMRAH_KEYS : [[...queryKeys.customers, "detail"]];
    const result = await run(() => api.patch<Pilgrim>(`/umrah/pilgrims/${pilgrim.id}`, change), { invalidate: keys });
    if (result.ok) {
      client.setQueryData<UmrahPackageDetail>(
        umrahPackageKey(pkg.id),
        (old) => old && { ...old, pilgrims: old.pilgrims.map((p) => (p.id === pilgrim.id ? result.data : p)) },
      );
    }
    return result.ok;
  };

  const term = query.trim().toLowerCase();
  const shown = pkg.pilgrims.filter(
    (p) => (!visa || p.visaStatus === visa) && [p.name, p.nameLatin, p.passport].some((value) => value?.toLowerCase().includes(term)),
  );

  if (pkg.pilgrims.length === 0) return <p className="py-16 text-center text-sm text-muted-foreground">لا يوجد معتمرون مسجلون بعد.</p>;

  return (
    <div>
      <div className="flex flex-col gap-3 border-b p-4 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap gap-2" role="group" aria-label="التصفية حسب حالة التأشيرة">
          {VISA_STATUSES.map((status) => {
            const count = pkg.pilgrims.filter((p) => p.visaStatus === status).length;
            if (count === 0 && visa !== status) return null;
            return (
              <button
                key={status}
                type="button"
                aria-pressed={visa === status}
                onClick={() => setVisa(visa === status ? null : status)}
                className={cn("rounded-full border px-3 py-1 text-xs font-bold", VISA_STATUS_STYLE[status], visa === status && "ring-2 ring-ring")}
              >
                {VISA_STATUS_LABELS[status]}: {count}
              </button>
            );
          })}
        </div>
        <div className="relative w-full md:w-72">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="الاسم أو رقم الجواز"
            aria-label="البحث في المعتمرين"
            className="pr-9"
          />
        </div>
      </div>

      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="text-xs text-muted-foreground">
              <TableHead className="ps-6">المعتمر</TableHead>
              <TableHead>الجواز</TableHead>
              <TableHead>التأشيرة</TableHead>
              <TableHead>الغرفة</TableHead>
              <TableHead>الحافلة</TableHead>
              <TableHead>السعر المتفق عليه</TableHead>
              <TableHead className="text-center">العقد</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} className="py-12 text-center text-muted-foreground">
                  لا يوجد معتمرون مطابقون.
                </TableCell>
              </TableRow>
            )}
            {shown.map((p) => (
              <TableRow key={p.id}>
                <TableCell className="ps-6">
                  <p className="font-bold text-gray-900">{p.name}</p>
                  <p className="text-xs text-gray-400">{[p.nationality, p.dateOfBirth].filter(Boolean).join(" · ")}</p>
                </TableCell>
                <TableCell>
                  <p dir="ltr" className="text-end font-mono font-bold text-gray-700">
                    {p.passport ?? "—"}
                  </p>
                  <PassportWarning expiry={p.passportExpiry} travel={pkg.returnDate ?? pkg.departure} />
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <Choice
                      label={`حالة تأشيرة ${p.name}`}
                      value={p.visaStatus}
                      options={VISA_STATUS_OPTIONS}
                      onChange={(value) => void save(p, { visaStatus: value as VisaStatus })}
                      className={cn("w-32 rounded-full text-xs font-bold", VISA_STATUS_STYLE[p.visaStatus])}
                    />
                    <Cell
                      label={`رقم تأشيرة ${p.name}`}
                      placeholder="الرقم"
                      value={p.visaNumber}
                      maxLength={50}
                      onSave={(v) => save(p, { visaNumber: v })}
                      className="w-28"
                    />
                  </div>
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <Choice
                      label={`نوع غرفة ${p.name}`}
                      value={p.roomType}
                      options={ROOM_TYPE_OPTIONS}
                      onChange={(value) => void save(p, { roomType: value as Pilgrim["roomType"] })}
                      className="w-24 text-xs"
                    />
                    <Cell
                      label={`رقم غرفة ${p.name}`}
                      placeholder="الرقم"
                      value={p.roomNumber}
                      maxLength={20}
                      onSave={(v) => save(p, { roomNumber: v })}
                      className="w-20"
                    />
                  </div>
                </TableCell>
                <TableCell>
                  <Cell
                    label={`حافلة ${p.name}`}
                    placeholder="الرقم"
                    value={p.busNumber}
                    maxLength={20}
                    onSave={(v) => save(p, { busNumber: v })}
                    className="w-16"
                  />
                </TableCell>
                <TableCell>
                  <Cell
                    label={`سعر ${p.name}`}
                    value={String(p.price)}
                    inputMode="decimal"
                    check={(text) => priceRule.safeParse(text).error?.issues[0]?.message}
                    onSave={(v) => save(p, { price: Number(v) })}
                    className="w-28"
                  />
                </TableCell>
                <TableCell className="text-center">
                  <Button variant="ghost" size="icon-sm" onClick={() => onContract(p)} aria-label={`طباعة عقد ${p.name}`} title="طباعة العقد">
                    <FileText aria-hidden />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

/** Red when the passport is expired by the trip; orange when it has under six months left (the usual visa condition). */
function PassportWarning({ expiry, travel }: { expiry: string | null; travel: string | null }) {
  if (!expiry || !travel) return null;
  const days = (Date.parse(expiry) - Date.parse(travel)) / 86_400_000;
  if (days >= 180) return null;
  return (
    <p className={cn("text-[11px] font-bold", days < 0 ? "text-red-600" : "text-orange-600")}>
      {days < 0 ? "ينتهي قبل الرحلة" : "صلاحية أقل من 6 أشهر"}
    </p>
  );
}

function Choice({
  label,
  value,
  options,
  onChange,
  className,
}: {
  label: string;
  value: string;
  options: ReadonlyArray<{ value: string; label: string }>;
  onChange: (value: string) => void;
  className?: string;
}) {
  return (
    <Select value={value} onValueChange={(next) => next !== value && onChange(next)}>
      <SelectTrigger size="sm" aria-label={label} className={className}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** A small text field saved when left or on Enter; Escape gives the stored value back. */
function Cell({
  label,
  value,
  onSave,
  check,
  className,
  ...inputProps
}: {
  label: string;
  value: string | null;
  /** Resolves to false when refused. */
  onSave: (value: string) => Promise<boolean>;
  /** Message when the text cannot be saved. */
  check?: (text: string) => string | undefined;
  className?: string;
  placeholder?: string;
  maxLength?: number;
  inputMode?: "decimal";
}) {
  const stored = value ?? "";
  // What is being typed; null shows the stored value, so a saved change or a refetch appears by itself.
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const error = draft === null ? undefined : check?.(draft);

  const commit = async () => {
    const text = draft?.trim();
    if (text === undefined || saving) return;
    if (text !== stored && !error) {
      setSaving(true);
      await onSave(text);
      setSaving(false);
    }
    setDraft(null);
  };

  return (
    <Input
      {...inputProps}
      dir="ltr"
      aria-label={label}
      aria-invalid={!!error}
      title={error}
      autoComplete="off"
      value={draft ?? stored}
      readOnly={saving}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => void commit()}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") setDraft(null);
      }}
      className={cn("h-8 bg-card px-2 text-center text-xs", saving && "opacity-60", className)}
    />
  );
}

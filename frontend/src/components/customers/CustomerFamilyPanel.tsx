"use client";

import { useState } from "react";
import { Link as LinkIcon, MinusCircle, Plus, Search, Users2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api } from "@/lib/api/client";
import { queryKeys, useApiAction, useCustomerSummary } from "@/lib/api/queries";
import type { Customer, CustomerSummary } from "@/lib/api/types";

const RELATIONS = ["زوجة", "زوج", "ابن", "ابنة", "أب", "أم", "أخ", "أخت", "قريب"] as const;
const HEAD = "رب العائلة";

/**
 * A family is the customers sharing one `familyId`: the id of the customer
 * who started it (the head). A customer not linked yet is a family of one,
 * keyed by their own id.
 */
const familyKey = (customer: Pick<Customer, "id" | "familyId">) => customer.familyId || customer.id;

export function familyMembersOf(customer: Pick<Customer, "id" | "familyId">, everyone: CustomerSummary[]) {
  const key = familyKey(customer);
  // The head's familyId is their own id, so this includes them too.
  return everyone.filter((c) => c.id !== customer.id && c.familyId === key);
}

/** Links and unlinks family members. Saved at once, not with the form. */
export function CustomerFamilyPanel({ customer }: { customer: Customer }) {
  const run = useApiAction();
  const { data: everyone = [] } = useCustomerSummary();
  const [query, setQuery] = useState("");
  const [relation, setRelation] = useState<string>(RELATIONS[0]);
  const key = familyKey(customer);
  const members = familyMembersOf(customer, everyone);

  const term = query.trim().toLowerCase();
  const results =
    term.length < 2
      ? []
      : everyone
          .filter((c) => c.id !== customer.id && familyKey(c) !== key)
          .filter((c) => c.name.toLowerCase().includes(term) || c.nameLatin?.toLowerCase().includes(term) || c.phone?.includes(term))
          .slice(0, 20);

  const link = (target: CustomerSummary) =>
    run(
      async () => {
        await api.patch(`/customers/${target.id}`, { familyId: key, familyRelation: relation });
        // The current customer becomes the head when they start the family.
        if (!customer.familyId) await api.patch(`/customers/${customer.id}`, { familyId: key, familyRelation: HEAD });
      },
      { success: `تم ربط ${target.name} بالعائلة`, invalidate: [queryKeys.customers] },
    ).then((result) => result.ok && setQuery(""));

  const unlink = (member: CustomerSummary) =>
    run(() => api.patch(`/customers/${member.id}`, { familyId: "", familyRelation: "" }), {
      success: `تم فك ارتباط ${member.name}`,
      invalidate: [queryKeys.customers],
    });

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-amber-100 bg-amber-50 p-5">
        <div className="mb-4 flex items-start gap-3">
          <Users2 className="mt-1 text-amber-600" size={20} aria-hidden />
          <div>
            <h4 className="text-sm font-bold text-amber-900">إضافة أفراد للعائلة</h4>
            <p className="mt-1 text-xs text-amber-700">ابحث عن عميل مسجل لربطه بعائلة هذا العميل.</p>
          </div>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search aria-hidden className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ابحث بالاسم أو الهاتف (حرفان على الأقل)..."
              aria-label="البحث عن عميل لربطه"
              className="pr-9"
            />
          </div>
          <Select value={relation} onValueChange={setRelation}>
            <SelectTrigger className="w-full bg-card data-[size=default]:h-10 sm:w-36" aria-label="صلة القرابة">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {RELATIONS.map((r) => (
                <SelectItem key={r} value={r}>
                  {r}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {term.length >= 2 && (
          <ul className="mt-2 max-h-48 divide-y divide-gray-50 overflow-y-auto rounded-lg border border-gray-100 bg-card">
            {results.length === 0 ? (
              <li className="p-3 text-center text-xs text-muted-foreground">لا توجد نتائج مطابقة</li>
            ) : (
              results.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-2 p-3">
                  <div>
                    <p className="text-sm font-bold text-gray-800">{c.name}</p>
                    <p dir="ltr" className="text-end font-mono text-xs text-gray-500">
                      {c.phone || "—"}
                    </p>
                  </div>
                  <Button type="button" size="sm" variant="secondary" onClick={() => void link(c)}>
                    <Plus aria-hidden /> ربط ك{relation}
                  </Button>
                </li>
              ))
            )}
          </ul>
        )}
      </section>

      <section className="rounded-xl border border-gray-100 bg-card p-5 shadow-sm">
        <h4 className="mb-4 flex items-center gap-2 text-sm font-bold text-gray-900">
          <LinkIcon size={16} className="text-blue-500" aria-hidden /> أفراد هذه العائلة ({members.length})
        </h4>
        {members.length === 0 ? (
          <p className="py-8 text-center text-xs text-gray-400">هذا العميل غير مرتبط بأفراد آخرين.</p>
        ) : (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {members.map((member) => (
              <li key={member.id} className="flex items-center justify-between rounded-lg border border-gray-100 bg-gray-50 p-3">
                <div>
                  <p className="text-sm font-bold text-gray-800">{member.name}</p>
                  <p className="text-[10px] text-gray-500">
                    {member.familyRelation || "قريب"} • <span dir="ltr">{member.phone || "بدون هاتف"}</span>
                  </p>
                </div>
                {member.id !== key && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => void unlink(member)}
                    aria-label={`فك ارتباط ${member.name}`}
                    title="فك الارتباط"
                    className="hover:text-red-600"
                  >
                    <MinusCircle aria-hidden />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

"use client";

import { useState } from "react";
import { Link as LinkIcon, MinusCircle, Plus, Search, Users2 } from "lucide-react";
import { useTranslations } from "use-intl";
import { ReadFailed } from "@/components/data/ReadFailed";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { familyToJoin } from "@/lib/api/family";
import { queryKeys, useApiAction, useCustomerSummary } from "@/lib/api/queries";
import type { Customer, CustomerSummary } from "@/lib/api/types";
import { useStoredLabels } from "@/lib/i18n/use-stored-labels";
import { FAMILY_RELATIONS, familyKey, familyMembersOf, inFamily } from "@/lib/family";

/** Links and unlinks family members. Saved at once, not with the form. */
export function CustomerFamilyPanel({ customer }: { customer: Customer }) {
  const t = useTranslations("customers.family");
  const common = useTranslations("common");
  const stored = useStoredLabels();
  const run = useApiAction();
  const names = { familyId: { label: useTranslations("customers.form")("tabs.family"), text: null } };
  const { data: everyone = [], error } = useCustomerSummary();
  const [query, setQuery] = useState("");
  const [relation, setRelation] = useState<string>(FAMILY_RELATIONS[0]);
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
      async (save) => {
        // This customer's family first: alone in it, nobody is misplaced.
        const family = await familyToJoin(save, customer, names);
        await save.edit(`/customers/${target.id}`, inFamily(target, family, relation), names);
      },
      { success: t("linked", { name: target.name }), invalidate: [queryKeys.customers] },
    ).then((result) => result.ok && setQuery(""));

  const unlink = (member: CustomerSummary) =>
    run((save) => save.edit(`/customers/${member.id}`, inFamily(member, "", ""), names), {
      success: t("unlinked", { name: member.name }),
      invalidate: [queryKeys.customers],
    });

  if (error && everyone.length === 0) return <ReadFailed error={error} />;

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-amber-100 bg-amber-50 p-5">
        <div className="mb-4 flex items-start gap-3">
          <Users2 className="mt-1 text-amber-600" size={20} aria-hidden />
          <div>
            <h3 className="text-sm font-bold text-amber-900">{t("title")}</h3>
            <p className="mt-1 text-xs text-amber-700">{t("help")}</p>
          </div>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search aria-hidden className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("searchHint")} aria-label={t("search")} className="ps-9" />
          </div>
          <Select value={relation} onValueChange={setRelation}>
            <SelectTrigger className="w-full bg-card data-[size=default]:h-10 sm:w-36" aria-label={t("relation")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {FAMILY_RELATIONS.map((r) => (
                <SelectItem key={r} value={r}>
                  {stored.relation(r)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {term.length >= 2 && (
          <ul className="mt-2 max-h-48 divide-y divide-gray-50 overflow-y-auto rounded-lg border border-gray-100 bg-card">
            {results.length === 0 ? (
              <li className="p-3 text-center text-xs text-muted-foreground">{t("noResults")}</li>
            ) : (
              results.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-2 p-3">
                  <div>
                    <p className="text-sm font-bold text-gray-800">{c.name}</p>
                    <p dir="ltr" className="text-page-start font-mono text-xs text-gray-500">
                      {c.phone || "—"}
                    </p>
                  </div>
                  <Button type="button" size="sm" variant="secondary" onClick={() => void link(c)}>
                    <Plus aria-hidden /> {t("link", { relation: stored.relation(relation) })}
                  </Button>
                </li>
              ))
            )}
          </ul>
        )}
      </section>

      <section className="rounded-xl border border-gray-100 bg-card p-5 shadow-sm">
        <h3 className="mb-4 flex items-center gap-2 text-sm font-bold text-gray-900">
          <LinkIcon size={16} className="text-blue-500" aria-hidden /> {t("members", { count: members.length })}
        </h3>
        {members.length === 0 ? (
          <p className="py-8 text-center text-xs text-gray-500">{t("empty")}</p>
        ) : (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {members.map((member) => (
              <li key={member.id} className="flex items-center justify-between rounded-lg border border-gray-100 bg-gray-50 p-3">
                <div>
                  <p className="text-sm font-bold text-gray-800">{member.name}</p>
                  <p className="text-xs text-gray-500">
                    {stored.relation(member.familyRelation)} • <span dir="ltr">{member.phone || common("noPhone")}</span>
                  </p>
                </div>
                {member.id !== key && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => void unlink(member)}
                    aria-label={t("unlink", { name: member.name })}
                    title={t("unlinkTitle")}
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

import { useState } from "react";
import { useTranslations } from "use-intl";
import { SearchInput } from "@/components/form/SearchInput";
import { Checkbox } from "@/components/ui/checkbox";
import type { Pilgrim, UmrahPackageDetail } from "@/lib/api/types";

/** Everyone on the programme, found by name, passport or booking. */
export function PeopleList({
  pkg,
  ticked,
  onChange,
}: {
  pkg: UmrahPackageDetail;
  ticked: ReadonlySet<string>;
  onChange: (ids: ReadonlySet<string>) => void;
}) {
  const t = useTranslations("umrah.printing");
  const manifest = useTranslations("umrah.manifest");
  const [query, setQuery] = useState("");
  const references = new Map(pkg.bookings.map((booking) => [booking.id, booking.reference]));
  const term = query.trim().toLowerCase();
  const shown = pkg.pilgrims.filter((p) =>
    [p.name, p.nameLatin, p.passport, references.get(p.bookingId)].some((value) => value?.toLowerCase().includes(term)),
  );
  const count = shown.filter((p) => ticked.has(p.id)).length;
  const all = shown.length > 0 && count === shown.length;
  const tick = (people: readonly Pilgrim[], on: boolean) => {
    const next = new Set(ticked);
    for (const { id } of people)
      if (on) next.add(id);
      else next.delete(id);
    onChange(next);
  };

  return (
    <div className="max-w-xl rounded-xl border">
      <div className="flex flex-col gap-3 border-b p-3 sm:flex-row sm:items-center">
        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium whitespace-nowrap sm:min-h-0">
          <Checkbox
            checked={all ? true : count > 0 ? "indeterminate" : false}
            disabled={shown.length === 0}
            onCheckedChange={() => tick(shown, !all)}
          />
          {t("tickShown", { count: shown.length })}
        </label>
        <SearchInput value={query} onChange={setQuery} label={manifest("search")} placeholder={t("searchHint")} className="flex-1" />
      </div>
      <ul className="max-h-80 divide-y overflow-y-auto">
        {shown.map((p) => (
          <li key={p.id}>
            <label className="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-1.5 text-sm hover:bg-muted/50">
              <Checkbox checked={ticked.has(p.id)} onCheckedChange={() => tick([p], !ticked.has(p.id))} />
              <span className="min-w-0 flex-1 font-medium">{p.name}</span>
              <bdi className="text-xs text-muted-foreground">{references.get(p.bookingId)}</bdi>
            </label>
          </li>
        ))}
        {shown.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted-foreground">{t("nobodyFound")}</li>}
      </ul>
    </div>
  );
}

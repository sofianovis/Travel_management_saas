"use client";

import { Section } from "@/components/data/Section";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "use-intl";
import { Search, X } from "lucide-react";
import { DateFilter } from "@/components/data/DateFilter";
import { FilterSelect } from "@/components/data/FilterSelect";
import { Pagination } from "@/components/data/Pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useActivityPage, useStaff, type ActivityListParams } from "@/lib/api/queries";
import { formatDateTime } from "@/lib/format";
import { DATE_ONLY_PATTERN } from "@/lib/forms/rules";
import { pageFrom, useLastPageFallback, useSearchText } from "@/lib/list-params";
import { useStoredLabels } from "@/lib/i18n/use-stored-labels";
import { cn } from "cn";

const NO_FILTERS = { search: "", userId: "", from: "", to: "" } as const;
const dayFrom = (value: string | null) => (value && DATE_ONLY_PATTERN.test(value) ? value : "");

/** Reads the filters from the URL, like the other lists. */
function useListParams(): [ActivityListParams, (next: Partial<ActivityListParams>) => void] {
  const url = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const params: ActivityListParams = {
    page: pageFrom(url.get("page")),
    search: url.get("q") ?? "",
    userId: url.get("by") ?? "",
    from: dayFrom(url.get("from")),
    to: dayFrom(url.get("to")),
  };

  const update = (next: Partial<ActivityListParams>) => {
    const p = { ...params, ...next };
    const qs = new URLSearchParams({ tab: "activity" });
    if (p.search) qs.set("q", p.search);
    if (p.userId) qs.set("by", p.userId);
    if (p.from) qs.set("from", p.from);
    if (p.to) qs.set("to", p.to);
    if (p.page > 1) qs.set("page", String(p.page));
    router.replace(`${pathname}?${qs}`, { scroll: false });
  };

  return [params, update];
}

/** Who did what, newest first. `people`: the filter by person (admins only: it lists the accounts). */
export function ActivityPanel({ people = true }: { people?: boolean }) {
  const t = useTranslations("settings.activity");
  const labels = useTranslations("labels");
  const stored = useStoredLabels();
  const [params, setParams] = useListParams();
  const { data, isPending, isFetching } = useActivityPage(params);
  const { data: staff = [] } = useStaff(people);
  const [searchText, setSearchText] = useSearchText(params.search, (search) => setParams({ search, page: 1 }));
  useLastPageFallback(data, params.page, (page) => setParams({ page }));
  const filtered = !!(params.search || params.userId || params.from || params.to);

  return (
    <Section title={t("title")} description={t("description")}>
      <div className="flex flex-wrap items-center gap-2 border-b border-gray-100 p-5">
        <div className="relative w-full md:w-72">
          <Search aria-hidden className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder={t("searchHint")}
            aria-label={t("search")}
            className="ps-9"
          />
        </div>
        {people && (
          <FilterSelect
            label={t("person")}
            allLabel={t("everyone")}
            value={params.userId}
            options={staff.map((user) => ({ value: user.id, label: user.isActive ? user.name : t("former", { name: user.name }) }))}
            onChange={(userId) => setParams({ userId, page: 1 })}
          />
        )}
        <DateFilter label={t("from")} value={params.from} onChange={(from) => setParams({ from, page: 1 })} />
        <DateFilter label={t("to")} value={params.to} onChange={(to) => setParams({ to, page: 1 })} />
        {filtered && (
          <Button variant="ghost" size="sm" onClick={() => setParams({ ...NO_FILTERS, page: 1 })}>
            <X aria-hidden /> {t("clear")}
          </Button>
        )}
      </div>

      {isPending ? (
        <div className="space-y-3 p-5">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      ) : data?.items.length ? (
        <ul className={cn("divide-y divide-gray-100", isFetching && "opacity-60")}>
          {data.items.map((entry) => (
            <li key={entry.id} className="px-5 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-gray-800">{entry.user?.name ?? t("deletedUser")}</span>
                {entry.user && <span className="text-xs text-muted-foreground">{labels(`role.${entry.user.role}`)}</span>}
                <Badge variant="secondary">{stored.action(entry.action)}</Badge>
                <time dateTime={entry.createdAt} dir="ltr" className="ms-auto text-xs text-muted-foreground">
                  {formatDateTime(entry.createdAt)}
                </time>
              </div>
              <p className="mt-1 text-sm break-words text-muted-foreground">{entry.details}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="py-12 text-center text-muted-foreground">{filtered ? t("noMatch") : t("empty")}</p>
      )}
      {data && <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPageChange={(page) => setParams({ page })} />}
    </Section>
  );
}

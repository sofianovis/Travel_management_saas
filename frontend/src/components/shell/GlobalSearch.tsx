"use client";

import { useEffect, useId, useState, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { CreditCard, Plane, Search, Ticket, Users, type LucideIcon } from "lucide-react";
import { cn } from "cn";
import { MIN_SEARCH_LENGTH, useGlobalSearch, type SearchKind, type SearchResult } from "./use-global-search";

const KINDS: Record<SearchKind, { label: string; icon: LucideIcon; tone: string }> = {
  customer: { label: "عميل", icon: Users, tone: "text-blue-600" },
  pilgrim: { label: "معتمر", icon: Users, tone: "text-blue-600" },
  umrah: { label: "عمرة", icon: Plane, tone: "text-purple-600" },
  booking: { label: "حجز", icon: Ticket, tone: "text-orange-700" },
  entry: { label: "معاملة", icon: CreditCard, tone: "text-green-700" },
};

/**
 * Search across every section (the ARIA combobox pattern): the arrow keys
 * move through the results, Enter opens one, Escape closes the list.
 * `inline` shows the results in the page flow, for the phone's search dialog.
 */
export function GlobalSearch({ inline = false, onNavigate }: { inline?: boolean; onNavigate?: () => void }) {
  const id = useId();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [term, setTerm] = useState(""); // the query, once typing pauses
  const [open, setOpen] = useState(false);
  // Remembers which term it belongs to, so new results start with none chosen.
  const [choice, setChoice] = useState({ term: "", index: -1 });

  useEffect(() => {
    const timer = setTimeout(() => setTerm(query.trim()), 300);
    return () => clearTimeout(timer);
  }, [query]);

  const { results, pending } = useGlobalSearch(term);
  const shown = open && term.length >= MIN_SEARCH_LENGTH;
  const active = choice.term === term && choice.index < results.length ? choice.index : -1;
  const optionId = (index: number) => `${id}-option-${index}`;

  const go = (result: SearchResult) => {
    setOpen(false);
    setQuery("");
    router.push(result.url);
    onNavigate?.();
  };

  const move = (index: number) => {
    setChoice({ term, index });
    document.getElementById(optionId(index))?.scrollIntoView({ block: "nearest" });
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape" && shown && !inline) return setOpen(false);
    if (!shown || results.length === 0) return;
    if (e.key === "ArrowDown") move((active + 1) % results.length);
    else if (e.key === "ArrowUp") move(active <= 0 ? results.length - 1 : active - 1);
    else if (e.key === "Enter" && active >= 0) go(results[active]);
    else return;
    e.preventDefault();
  };

  const status = !shown ? "" : pending ? "جارٍ البحث..." : results.length === 0 ? `لا توجد نتائج مطابقة لـ «${term}»` : "";

  return (
    <div
      className="relative w-full"
      // Leaving the search (a click or Tab elsewhere) closes the list.
      onBlur={(e) => !inline && !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}
    >
      {!inline && <Search className="pointer-events-none absolute top-1/2 right-3 size-4.5 -translate-y-1/2 text-gray-500" aria-hidden />}
      <input
        type="search"
        role="combobox"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        placeholder="عميل، جواز سفر، حجز، PNR، معاملة..."
        aria-label="البحث في كل الأقسام"
        aria-expanded={shown && results.length > 0}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? optionId(active) : undefined}
        autoComplete="off"
        className={cn(
          "w-full rounded-xl border border-gray-200 bg-gray-50 py-2.5 text-base font-medium placeholder:text-gray-500 focus-visible:border-primary focus-visible:bg-white focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:outline-none md:text-sm",
          inline ? "px-4" : "pr-10 pl-4",
        )}
      />

      <div
        hidden={!shown}
        className={cn(
          !inline && "absolute top-full z-50 mt-2 w-full overflow-hidden rounded-xl border border-gray-100 bg-white shadow-2xl",
          inline && "mt-3",
        )}
      >
        <p role="status" className={cn("text-center text-sm text-gray-600", status && "p-4")}>
          {status}
          {shown && !pending && results.length > 0 && <span className="sr-only">عدد النتائج: {results.length}</span>}
        </p>
        <ul id={`${id}-list`} role="listbox" aria-label="نتائج البحث" className={cn("overflow-y-auto", inline ? "max-h-[60dvh]" : "max-h-[350px]")}>
          {!pending &&
            results.map((result, i) => {
              const { label, icon: Icon, tone } = KINDS[result.kind];
              return (
                <li
                  key={`${result.kind}-${result.id}`}
                  id={optionId(i)}
                  role="option"
                  aria-selected={i === active}
                  // Keeps the focus in the field, so the list is still there for the click.
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => go(result)}
                  className={cn("flex cursor-pointer items-center gap-3 border-b border-gray-50 p-3 hover:bg-gray-50", i === active && "bg-gray-100")}
                >
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-gray-100">
                    <Icon className={cn("size-4", tone)} aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold text-gray-900">{result.title}</span>
                    <span className="block truncate text-xs text-gray-600">{result.subtitle}</span>
                  </span>
                  <span className="shrink-0 rounded bg-gray-100 px-2 py-1 text-xs font-bold text-gray-600">{label}</span>
                </li>
              );
            })}
        </ul>
      </div>
    </div>
  );
}

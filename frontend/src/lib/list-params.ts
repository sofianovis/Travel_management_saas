"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { backButton } from "./back-button";

/** Helpers for paged lists whose filters live in the page URL. */

/** `value` when it is one of the allowed ones, else the fallback (the URL can hold anything). */
export function oneOf<T extends string, F extends string>(value: string | null, allowed: readonly T[], fallback: F): T | F {
  return (allowed as readonly string[]).includes(value ?? "") ? (value as T) : fallback;
}

/**
 * Puts the filters in the address. Nothing is asked of the server: without a
 * connection, a press on a filter must not leave the application.
 */
export function replaceQuery(params: URLSearchParams | Record<string, string>) {
  const query = new URLSearchParams(params).toString();
  backButton().replaceAddress(location.pathname + (query && `?${query}`));
}

/** The `?page=` number, at least 1. */
export const pageFrom = (value: string | null) => Math.max(1, Number.parseInt(value ?? "1", 10) || 1);

/**
 * The text of the search box. `apply` runs 300 ms after typing stops; when
 * the URL changes by itself (a result picked in the navbar), the box follows.
 */
export function useSearchText(urlSearch: string, apply: (search: string) => void) {
  const [text, setText] = useState(urlSearch);
  const [synced, setSynced] = useState(urlSearch);
  if (urlSearch !== synced) {
    setSynced(urlSearch);
    if (urlSearch !== text.trim()) setText(urlSearch);
  }
  const onPause = useEffectEvent((value: string) => {
    if (value !== urlSearch) apply(value);
  });
  useEffect(() => {
    const timer = setTimeout(() => onPause(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);
  return [text, setText] as const;
}

/** A page past the end (e.g. after deleting its last row) falls back to the last page. */
export function useLastPageFallback(data: { total: number; pageSize: number } | undefined, page: number, goTo: (page: number) => void) {
  const last = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : undefined;
  const check = useEffectEvent((lastPage: number) => {
    if (page > lastPage) goTo(lastPage);
  });
  useEffect(() => {
    if (last !== undefined) check(last);
  }, [last]);
}

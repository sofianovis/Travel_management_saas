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
 * The text of the search box, which every list keeps in `?q=`. `apply` runs 300 ms after typing stops; when
 * the URL changes by itself (a result picked in the navbar), the box follows.
 * Our own text comes back from the URL a moment later: by then more may have
 * been typed, which it must not erase. `location` is what was written last;
 * `urlSearch` is behind it while the page is being drawn again.
 */
export function useSearchText(urlSearch: string, apply: (search: string) => void) {
  const [text, setText] = useState(urlSearch);
  const [synced, setSynced] = useState(urlSearch);
  /** Sent to the URL and not back yet, oldest first. */
  const [sent, setSent] = useState<readonly string[]>([]);
  if (urlSearch !== synced) {
    setSynced(urlSearch);
    const ours = sent.indexOf(urlSearch);
    setSent(ours === -1 ? [] : sent.slice(ours + 1));
    if (ours === -1 && urlSearch !== text.trim()) setText(urlSearch);
  }
  const onPause = useEffectEvent((value: string) => {
    if (value === (new URLSearchParams(location.search).get("q") ?? "")) {
      // Written by a filter or another tab: what we sent before will not come back.
      if (urlSearch === value) setSent([]);
      return;
    }
    setSent((before) => [...before, value]);
    apply(value);
  });
  useEffect(() => {
    const timer = setTimeout(() => onPause(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);
  return [text, setText] as const;
}

/** Nothing on this page, but there are others: useLastPageFallback is about to show one. Not an empty list. */
export const isPastEnd = (data: { total: number; items: readonly unknown[] } | undefined) => !!data && data.items.length === 0 && data.total > 0;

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

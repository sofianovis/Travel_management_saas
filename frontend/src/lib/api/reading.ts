"use client";

import { useState, useSyncExternalStore } from "react";
import { useQueryClient, type Query, type UseQueryResult } from "@tanstack/react-query";
import { ApiError } from "./client";

/*
 * When the server cannot be read (docs/FORMS.md): the pages keep what they
 * had, one line at the top says so, and "try again" reads everything again.
 */

/** No answer, or a server in trouble. A refusal (4xx) has its own words. */
export const isTrouble = (error: unknown) => error instanceof ApiError && (error.status === 0 || error.status >= 500);

/** Asked for by something on screen (not by a search emptied since), and its last read failed. */
const failed = (query: Query) => query.state.status === "error" && query.isActive();

/** Whether something on screen could not be read. */
export function useReadingTrouble(): boolean {
  const client = useQueryClient();
  return useSyncExternalStore(
    (notify) => client.getQueryCache().subscribe(notify),
    () =>
      client
        .getQueryCache()
        .getAll()
        .some((query) => failed(query) && isTrouble(query.state.error)),
    () => false,
  );
}

/** Reads again whatever is on screen and failed. */
export function useReadAgain(): () => void {
  const client = useQueryClient();
  return () => void client.refetchQueries({ predicate: failed });
}

/**
 * The last data that was read, kept when the next read fails: a filter or a
 * page chosen without a connection does not empty the list.
 */
export function useKept<T>({ data, isPending, isFetching, isError }: UseQueryResult<T>) {
  const [last, setLast] = useState(data);
  if (data !== undefined && data !== last) setLast(data);
  return { data: data ?? last, isPending: isPending && last === undefined, isFetching, isError };
}

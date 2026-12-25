"use client";

import { createContext, useContext } from "react";
import type { Right } from "@/lib/api/types";
import { can } from "@/lib/rights";
import type { SessionUser } from "@/lib/session";

/** The signed-in user, provided by AppShell to every page under (dashboard). */
export const SessionContext = createContext<SessionUser | null>(null);

/**
 * The signed-in user. Only valid inside the (dashboard) route group, where
 * AppShell renders children only once a session is confirmed.
 */
export function useSessionUser(): SessionUser {
  const user = useContext(SessionContext);
  if (!user) throw new Error("useSessionUser must be used inside AppShell");
  return user;
}

/** Whether the signed-in user has a right (lib/rights.ts). Only shapes the screens: the API checks again. */
export function useCan(): (right: Right) => boolean {
  const user = useSessionUser();
  return (right) => can(user, right);
}

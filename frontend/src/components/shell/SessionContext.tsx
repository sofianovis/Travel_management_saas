"use client";

import { createContext, useContext } from "react";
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

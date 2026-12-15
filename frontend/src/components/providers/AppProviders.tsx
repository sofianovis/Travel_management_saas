"use client";

import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Direction } from "radix-ui";
import { toast, Toaster } from "sonner";
import { ApiError, errorMessage } from "@/lib/api/client";
import { getSessionSnapshot, subscribeSession } from "@/lib/session";

/** Who the cached data belongs to (user, and support session or not). */
function sessionOwner(): string {
  const state = getSessionSnapshot();
  return state.status === "signedIn" ? `${state.user.id}:${state.support}` : "";
}

function makeQueryClient() {
  return new QueryClient({
    // A failed read is reported once, wherever it happened. Mutations report
    // their own errors (the caller knows what was being saved).
    queryCache: new QueryCache({
      onError: (error) => {
        const message = errorMessage(error, "تعذر تحميل البيانات");
        // Several lists failing for one reason show one toast (same id).
        toast.error(message, { id: message });
      },
    }),
    mutationCache: new MutationCache(),
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        // Retry network trouble and server errors once; a 4xx will not change.
        retry: (failures, error) => failures < 1 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
        refetchOnWindowFocus: false,
      },
    },
  });
}

/**
 * Providers for every page: the TanStack Query cache and the toast area.
 * The cache is emptied whenever the account changes, so data of one
 * agency or user is never shown to the next.
 */
export function AppProviders({ children }: { children: React.ReactNode }) {
  const [client] = useState(makeQueryClient);

  useEffect(() => {
    let owner = sessionOwner();
    return subscribeSession(() => {
      const next = sessionOwner();
      if (next !== owner) {
        owner = next;
        client.clear();
      }
    });
  }, [client]);

  return (
    // Radix components (menus, selects, dialogs) read the text direction from
    // this provider for keyboard navigation and placement; the app is Arabic.
    <Direction.Provider dir="rtl">
      <QueryClientProvider client={client}>
        {children}
        <Toaster dir="rtl" position="top-center" richColors closeButton toastOptions={{ className: "font-sans" }} />
      </QueryClientProvider>
    </Direction.Provider>
  );
}

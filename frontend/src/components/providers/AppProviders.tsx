"use client";

import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState, type CSSProperties } from "react";
import { Direction } from "radix-ui";
import { toast, Toaster } from "sonner";
import { IntlProvider } from "use-intl";
import { SaveQuestions } from "@/components/shell/SaveQuestions";
import { ApiError, errorMessage } from "@/lib/api/client";
import { isTrouble } from "@/lib/api/reading";
import { setBrowserMessages, tr } from "@/lib/i18n/browser";
import { DIRECTIONS, LOCALES, TIME_ZONE, type Language } from "@/lib/i18n/config";
import type { Messages } from "@/lib/i18n/messages";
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
        // Said by the line above the page, for as long as it lasts (ReadingBanner).
        if (isTrouble(error)) return;
        const message = errorMessage(error, tr("common.errors.loading"));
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
        // Also tried when the browser believes it is offline: it is often wrong, and a paused read says nothing.
        networkMode: "always",
        refetchOnReconnect: true,
      },
    },
  });
}

/** Gives the texts to the code outside React. First in the tree, so its effect runs before the others'. */
function BrowserMessages({ language, messages }: { language: Language; messages: Messages }) {
  useEffect(() => setBrowserMessages(language, messages), [language, messages]);
  return null;
}

/**
 * Providers for every page: the language, the TanStack Query cache and the
 * toast area.
 *
 * The cache is emptied whenever the account changes, so data of one
 * agency or user is never shown to the next.
 */
export function AppProviders({ language, messages, children }: { language: Language; messages: Messages; children: React.ReactNode }) {
  const direction = DIRECTIONS[language];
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
    <IntlProvider locale={LOCALES[language]} messages={messages} timeZone={TIME_ZONE}>
      <BrowserMessages language={language} messages={messages} />
      {/* Radix components (menus, selects, dialogs) read the text direction
          from this provider for keyboard navigation and placement. */}
      <Direction.Provider dir={direction}>
        <QueryClientProvider client={client}>
          {children}
          <SaveQuestions />
          <Toaster
            dir={direction}
            position="top-center"
            richColors
            closeButton
            toastOptions={{ className: "font-sans" }}
            // The default red and green are slightly too light to read easily (contrast 4.3).
            style={{ "--error-text": "var(--color-red-700)", "--success-text": "var(--color-green-800)" } as CSSProperties}
          />
        </QueryClientProvider>
      </Direction.Provider>
    </IntlProvider>
  );
}

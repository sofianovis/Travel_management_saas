"use client";

import { useEffect, useEffectEvent, useId, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { createTranslator, IntlProvider, useLocale, useTranslations } from "use-intl";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DIRECTIONS, LANGUAGE_NAMES, LANGUAGES, LOCALES, TIME_ZONE, type Language } from "@/lib/i18n/config";
import { loadMessages, type Messages } from "@/lib/i18n/messages";
import { generatePDF } from "@/lib/pdfGenerator";

type Translator = ReturnType<typeof createTranslator<Messages>>;

interface PrintSheetProps {
  /** Name offered when saving as PDF; a function when it depends on the document's language. */
  title: string | ((t: Translator) => string);
  /** False while the document's data is loading. */
  ready: boolean;
  /** Called once printed, or when the user gives up. */
  onDone: () => void;
  /**
   * The document. Its texts must come from components rendered here (with
   * `useTranslations`): the caller's own are in the page's language.
   */
  children: ReactNode;
}

/**
 * Asks for the document's language (the client's may differ from the
 * user's), then prints the children: renders them off screen in that
 * language and hands them to the print window. Style the children inline,
 * because only the HTML is copied to that window.
 */
export function PrintSheet({ title, ready, onDone, children }: PrintSheetProps) {
  const t = useTranslations("common.print");
  const locale = useLocale();
  const [asking, setAsking] = useState(true);
  const [texts, setTexts] = useState<{ language: Language; messages: Messages } | null>(null);

  const choose = async (language: Language) => {
    setAsking(false);
    try {
      setTexts({ language, messages: await loadMessages(language) });
    } catch {
      toast.error(t("failed"));
      onDone();
    }
  };

  return (
    <>
      <Dialog open={asking} onOpenChange={(open) => !open && onDone()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("title")}</DialogTitle>
            <DialogDescription>{t("language")}</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            {LANGUAGES.map((language) => {
              // The page's own language has the focus, so Enter is enough.
              const own = LOCALES[language] === locale;
              return (
                <Button
                  key={language}
                  lang={language}
                  size="lg"
                  variant={own ? "default" : "outline"}
                  data-autofocus={own || undefined}
                  onClick={() => void choose(language)}
                >
                  {LANGUAGE_NAMES[language]}
                </Button>
              );
            })}
          </div>
        </DialogContent>
      </Dialog>
      {texts && ready && (
        <IntlProvider locale={LOCALES[texts.language]} messages={texts.messages} timeZone={TIME_ZONE}>
          <PrintedPage
            language={texts.language}
            title={typeof title === "string" ? title : title(createTranslator({ locale: LOCALES[texts.language], messages: texts.messages }))}
            onDone={onDone}
          >
            {children}
          </PrintedPage>
        </IntlProvider>
      )}
    </>
  );
}

/** Mounted once everything is there, so nothing prints half filled. */
function PrintedPage({ language, title, onDone, children }: { language: Language; title: string; onDone: () => void; children: ReactNode }) {
  const id = useId();

  const print = useEffectEvent(async () => {
    await generatePDF(id, title);
    onDone();
  });
  useEffect(() => {
    // A timer, so React's double effect run in development prints once.
    const timer = setTimeout(() => void print(), 0);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div id={id} aria-hidden lang={language} dir={DIRECTIONS[language]} className="pointer-events-none fixed top-0 left-0 -z-50 w-[800px] opacity-0">
      {children}
    </div>
  );
}

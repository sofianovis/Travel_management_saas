"use client";

import { useEffect, useEffectEvent, useId, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { createTranslator, IntlProvider, useLocale, useTranslations } from "use-intl";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useReadingTrouble } from "@/lib/api/reading";
import { DIRECTIONS, LANGUAGE_NAMES, LANGUAGES, LOCALES, TIME_ZONE, type Language } from "@/lib/i18n/config";
import { loadMessages, type Messages } from "@/lib/i18n/messages";
import { produceDocument, type PrintOutput } from "@/lib/print-document";

type Translator = ReturnType<typeof createTranslator<Messages>>;

interface PrintSheetProps {
  /** Name offered when saving as PDF; a function when it depends on the document's language. */
  title: string | ((t: Translator) => string);
  /** Pages by default. */
  output?: PrintOutput;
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
 * user's), then prints the children or makes a picture of them: renders them
 * off screen in that language and hands them over (lib/print-document.ts).
 * Style the children inline, because only their HTML is copied.
 */
export function PrintSheet({ title, output = "pages", ready, onDone, children }: PrintSheetProps) {
  const t = useTranslations("common.print");
  const reading = useTranslations("common.reading");
  const locale = useLocale();
  const [asking, setAsking] = useState(true);
  const [texts, setTexts] = useState<{ language: Language; messages: Messages } | null>(null);
  const trouble = useReadingTrouble();
  // Chosen, but what the document needs is not there yet: the window stays, and says so when it cannot be read.
  const waiting = texts !== null && !ready;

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
      <Dialog open={asking || waiting} onOpenChange={(open) => !open && onDone()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t(output === "picture" ? "pictureTitle" : "title")}</DialogTitle>
            <DialogDescription>{t(output === "picture" ? "pictureLanguage" : "language")}</DialogDescription>
          </DialogHeader>
          {waiting && (trouble ? <p>{reading("noData")}</p> : <Skeleton className="h-16 w-full" />)}
          <div hidden={waiting} className={waiting ? undefined : "grid grid-cols-2 gap-3"}>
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
            output={output}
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
function PrintedPage({
  language,
  title,
  output,
  onDone,
  children,
}: {
  language: Language;
  title: string;
  output: PrintOutput;
  onDone: () => void;
  children: ReactNode;
}) {
  const id = useId();

  const print = useEffectEvent(async () => {
    const page = document.getElementById(id);
    if (page) await produceDocument(page, title, output);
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

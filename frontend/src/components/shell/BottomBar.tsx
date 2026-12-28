"use client";

import { useRef, useState, type ComponentType } from "react";
import { usePathname } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Plus } from "lucide-react";
import { useTranslations } from "use-intl";
import { ENTRIES, type Entry } from "@/components/entries/entries";
import type { EntryWindows } from "@/components/entries/EntryWindows";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "cn";
import { GoLink } from "./GoLink";
import { isActive, MENU } from "./menu";

/** Under the thumb: the pages opened most, on each side of the "+". The others are in the menu. */
const BEFORE = [
  { text: "today", href: "/" },
  { text: "bookings", href: "/bookings" },
] as const;
const AFTER = [
  { text: "umrah", href: "/hajj-umrah" },
  { text: "customers", href: "/customers" },
] as const;

/** The bar at the bottom of phones. It stays in view while a list scrolls. */
export function BottomBar() {
  const t = useTranslations("shell.bar");
  const pathname = usePathname();

  const link = ({ text, href }: (typeof BEFORE | typeof AFTER)[number]) => {
    const active = isActive(pathname, href);
    const Icon = MENU.find((item) => item.href === href)!.icon;
    return (
      <GoLink
        key={href}
        href={href}
        aria-current={active ? "page" : undefined}
        className={cn(
          "flex min-w-0 flex-col items-center justify-center gap-1 rounded-lg text-[11px] leading-none outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
          active ? "font-bold text-primary" : "font-medium text-gray-600",
        )}
      >
        <Icon aria-hidden className="size-6" />
        {t(text)}
      </GoLink>
    );
  };

  return (
    <nav
      aria-label={t("label")}
      className="fixed inset-x-0 bottom-0 z-40 grid h-(--bottom-bar) grid-cols-5 border-t border-gray-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden print:hidden"
    >
      {BEFORE.map(link)}
      {/* Keyed: going to another page closes the window left open. */}
      <AddButton key={pathname} />
      {AFTER.map(link)}
    </nav>
  );
}

/** "+": asks what to add, then opens its window over the page. */
function AddButton() {
  const t = useTranslations();
  const [asking, setAsking] = useState(false);
  /** Chosen, while its window is being loaded. */
  const [loading, setLoading] = useState<Entry | null>(null);
  const [entry, setEntry] = useState<Entry | null>(null);
  // The four windows are large: they are loaded at the first use, not with every page.
  const [Windows, setWindows] = useState<ComponentType<Parameters<typeof EntryWindows>[0]> | null>(null);
  const waiting = useRef(false);

  const choose = async (chosen: Entry) => {
    if (loading) return;
    setLoading(chosen);
    waiting.current = true;
    try {
      const loaded = await import("@/components/entries/EntryWindows");
      // Closed meanwhile: the person gave up.
      if (!waiting.current) return;
      setWindows(() => loaded.EntryWindows);
      setAsking(false);
      setEntry(chosen);
    } catch {
      toast.error(t("common.errors.unreachable"));
    } finally {
      setLoading(null);
    }
  };

  return (
    <>
      <div className="flex items-center justify-center">
        <Button
          onClick={() => setAsking(true)}
          aria-label={t("shell.bar.add")}
          aria-haspopup="dialog"
          className="size-12 rounded-2xl p-0 shadow-md [&_svg]:size-6!"
        >
          <Plus aria-hidden />
        </Button>
      </div>
      <Dialog
        open={asking}
        onOpenChange={(open) => {
          if (open) return;
          waiting.current = false;
          setAsking(false);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("shell.bar.add")}</DialogTitle>
            <DialogDescription>{t("shell.bar.addHint")}</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            {ENTRIES.map(({ entry: choice, icon: Icon }) => (
              <Button
                key={choice}
                variant="outline"
                // Not "disabled", which would drop the focus.
                aria-disabled={loading !== null}
                onClick={() => void choose(choice)}
                aria-label={t(`dashboard.entries.${choice}Label`)}
                className="h-auto flex-col gap-2 rounded-2xl py-5 text-base [&_svg]:size-7!"
              >
                {loading === choice ? <Loader2 aria-hidden className="animate-spin" /> : <Icon aria-hidden />}
                {t(`dashboard.entries.${choice}`)}
              </Button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
      {Windows && <Windows entry={entry} onClose={() => setEntry(null)} />}
    </>
  );
}

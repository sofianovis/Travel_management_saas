import type { ReactNode } from "react";
import { Activity } from "lucide-react";
import { LanguageSwitch } from "@/components/i18n/LanguageSwitch";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { cn } from "cn";

/** The branded frame shared by the sign-in and sign-up pages. */
export function AuthCard({
  title,
  subtitle,
  footer,
  wide = false,
  children,
}: {
  title: string;
  subtitle: string;
  /** Shown under the form, e.g. the link to the other auth page. */
  footer?: ReactNode;
  /** A wider card for longer forms. */
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <main className="flex min-h-screen flex-col justify-center px-4 py-12">
      <div className={cn("mx-auto w-full", wide ? "max-w-xl" : "max-w-md")}>
        <header className="mb-8 text-center">
          <Activity aria-hidden className="mx-auto mb-4 size-12 text-primary" strokeWidth={2.5} />
          <h1 className="text-3xl font-extrabold">{title}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{subtitle}</p>
        </header>
        <Card className="shadow-xl shadow-gray-900/5 [--card-spacing:--spacing(6)] sm:[--card-spacing:--spacing(10)]">
          <CardContent>{children}</CardContent>
          {footer && <CardFooter className="justify-center border-t bg-muted/50 py-5 text-sm">{footer}</CardFooter>}
        </Card>
        <LanguageSwitch className="mx-auto mt-6 text-muted-foreground hover:text-gray-900" />
      </div>
    </main>
  );
}

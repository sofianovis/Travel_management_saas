import type { Metadata } from "next";
import { Cairo } from "next/font/google"; // الخط العربي
import "./globals.css";
import { AppProviders } from "@/components/providers/AppProviders";
import { DIRECTIONS } from "@/lib/i18n/config";
import { loadMessages } from "@/lib/i18n/messages";
import { requestLanguage, serverTranslator } from "@/lib/i18n/server";

const cairo = Cairo({
  subsets: ["arabic", "latin"],
  variable: "--font-cairo",
});

export async function generateMetadata(): Promise<Metadata> {
  const t = await serverTranslator();
  return {
    // Each page adds its own name: "الحجوزات | النزلاء".
    title: { template: `%s | ${t("common.appName")}`, default: t("common.defaultTitle") },
    description: t("common.description"),
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const language = await requestLanguage();
  return (
    <html lang={language} dir={DIRECTIONS[language]} className={`${cairo.variable} h-full antialiased`}>
      <body className="min-h-full bg-background text-foreground flex flex-col font-sans">
        <AppProviders language={language} messages={await loadMessages(language)}>
          {children}
        </AppProviders>
      </body>
    </html>
  );
}

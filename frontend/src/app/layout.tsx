import type { Metadata } from "next";
import { Cairo } from "next/font/google"; // الخط العربي
import "./globals.css";
import { AppProviders } from "@/components/providers/AppProviders";

const cairo = Cairo({
  subsets: ["arabic", "latin"],
  variable: "--font-cairo",
});

export const metadata: Metadata = {
  // Each page adds its own name: "الحجوزات | النزلاء".
  title: { template: "%s | النزلاء", default: "منصة النزلاء - لوحة تحكم وكالة السفر" },
  description: "نظام إدارة وكالات السفر والسياحة - Elnouzalaa SaaS",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ar" dir="rtl" className={`${cairo.variable} h-full antialiased`}>
      <body className="min-h-full bg-background text-foreground flex flex-col font-sans">
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}

import type { Metadata, Viewport } from "next";
import { Manrope, Source_Serif_4 } from "next/font/google";
import { Suspense } from "react";
import { Header } from "@/components/Header";
import "./globals.css";

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin", "cyrillic"],
});

const display = Source_Serif_4({
  variable: "--font-fraunces",
  subsets: ["latin", "cyrillic"],
});

export const metadata: Metadata = {
  title: "LeadsBuySell — маркетплейс лидов",
  description:
    "Покупка и продажа лидов: объявления «Куплю» и «Продам», геофильтры, реакции и модерация.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="ru"
      className={`${manrope.variable} ${display.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <Suspense fallback={<div className="h-16 border-b border-[var(--line)]" />}>
          <Header />
        </Suspense>
        <main className="flex-1 py-6">{children}</main>
        <footer className="border-t border-[var(--line)] py-5 text-center text-sm text-[var(--muted)]">
          LeadsBuySell · маркетплейс спроса и предложения лидов
        </footer>
      </body>
    </html>
  );
}

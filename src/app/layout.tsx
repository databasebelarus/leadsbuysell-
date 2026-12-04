import type { Metadata, Viewport } from "next";
import { Manrope, Source_Serif_4 } from "next/font/google";
import { Suspense } from "react";
import { Header } from "@/components/Header";
import { SITE_URL } from "@/lib/site";
import "./globals.css";

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin", "cyrillic"],
});

const display = Source_Serif_4({
  variable: "--font-fraunces",
  subsets: ["latin", "cyrillic"],
});

const siteTitle = "LeadsBuySell — покупка и продажа лидов";
const siteDescription =
  "Площадка для покупки и продажи лидов: публикуйте объявления, находите предложения по категориям и географии и связывайтесь с авторами.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: siteTitle,
    template: "%s | LeadsBuySell",
  },
  description: siteDescription,
  applicationName: "LeadsBuySell",
  icons: {
    icon: [
      { url: "/favicon-96x96.png", type: "image/png", sizes: "96x96" },
    ],
    apple: [
      { url: "/apple-touch-icon.png", type: "image/png", sizes: "180x180" },
    ],
  },
  openGraph: {
    type: "website",
    locale: "ru_RU",
    siteName: "LeadsBuySell",
    title: siteTitle,
    description: siteDescription,
  },
  twitter: {
    card: "summary",
    title: siteTitle,
    description: siteDescription,
  },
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

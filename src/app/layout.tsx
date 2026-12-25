import type { Metadata, Viewport } from "next";
import { Manrope, Source_Serif_4 } from "next/font/google";
import Link from "next/link";
import { Suspense } from "react";
import { Header } from "@/components/Header";
import { HeaderFallback } from "@/components/HeaderFallback";
import { CurrentYear } from "@/components/CurrentYear";
import { Analytics } from "@/components/Analytics";
import { LegalContactEmail } from "@/components/LegalContactEmail";
import { LEGAL_CONTACT_TELEGRAM } from "@/lib/legal";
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
      // Расширения браузера (кошельки, переводчики) дописывают свои атрибуты
      // в <html> до гидратации. Это не расхождение нашего рендера.
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col">
        <Suspense fallback={<HeaderFallback />}>
          <Header />
        </Suspense>
        <Suspense fallback={null}>
          <Analytics />
        </Suspense>
        <main className="flex-1 py-6">{children}</main>
        <footer className="border-t border-[var(--line)] py-5 text-center text-sm text-[var(--muted)]">
          <div className="container space-y-3">
            <p>
              <span className="font-semibold text-[var(--brand-name)]">
                LeadsBuySell
              </span>{" "}
              · маркетплейс спроса и предложения лидов
            </p>
            <div className="flex flex-wrap justify-center gap-x-5 gap-y-2">
              <span>Связаться с администрацией:</span>
              <LegalContactEmail className="text-[var(--brand-name)] hover:opacity-75" />
              <a
                href={LEGAL_CONTACT_TELEGRAM}
                target="_blank"
                rel="noopener noreferrer"
                className="telegram-link hover:opacity-75"
              >
                Telegram
              </a>
            </div>
            <nav aria-label="Правовая информация" className="flex flex-wrap justify-center gap-x-5 gap-y-2">
              <Link href="/terms" className="hover:text-[var(--brand)]">
                Пользовательское соглашение
              </Link>
              <Link href="/privacy" className="hover:text-[var(--brand)]">
                Политика конфиденциальности
              </Link>
            </nav>
            <p>© <CurrentYear /> LeadsBuySell</p>
          </div>
        </footer>
      </body>
    </html>
  );
}

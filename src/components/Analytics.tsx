"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const GOOGLE_MEASUREMENT_ID = "G-T0C2LGDQJ9";
const YANDEX_COUNTER_ID = 114764597;

type YandexTag = ((...args: unknown[]) => void) & {
  a?: unknown[][];
  l?: number;
};

declare global {
  interface Window {
    dataLayer?: unknown[][];
    gtag?: (...args: unknown[]) => void;
    ym?: YandexTag;
    lbsAnalyticsScriptsInitialized?: boolean;
  }
}

export function Analytics() {
  const pagePath = usePathname();
  const [scriptsReady, setScriptsReady] = useState(false);

  useEffect(() => {
    if (
      process.env.NODE_ENV !== "production" ||
      !scriptsReady ||
      !pagePath
    ) {
      return;
    }

    const pageLocation = new URL(pagePath, window.location.origin).toString();
    const pageTitle = document.title;
    window.gtag?.("event", "page_view", {
      send_to: GOOGLE_MEASUREMENT_ID,
      page_path: pagePath,
      page_location: pageLocation,
      page_title: pageTitle,
    });
    window.ym?.(YANDEX_COUNTER_ID, "hit", pageLocation, { title: pageTitle });
  }, [pagePath, scriptsReady]);

  if (process.env.NODE_ENV !== "production") return null;

  return (
    <Script
      id="analytics-bootstrap"
      strategy="afterInteractive"
      onReady={() => setScriptsReady(true)}
    >
      {`
        if (!window.lbsAnalyticsScriptsInitialized) {
          window.dataLayer = window.dataLayer || [];
          window.gtag = window.gtag || function() { window.dataLayer.push(arguments); };
          window.gtag('js', new Date());
          window.gtag('config', '${GOOGLE_MEASUREMENT_ID}', { send_page_view: false });

          (function(m, e, t, r, i, k, a) {
            m[i] = m[i] || function() { (m[i].a = m[i].a || []).push(arguments); };
            m[i].l = 1 * new Date();
            k = e.createElement(t);
            a = e.getElementsByTagName(t)[0];
            k.async = 1;
            k.src = r;
            a.parentNode.insertBefore(k, a);
          })(window, document, 'script', 'https://mc.yandex.ru/metrika/tag.js', 'ym');

          window.ym(${YANDEX_COUNTER_ID}, 'init', {
            defer: true,
            clickmap: false,
            trackLinks: false
          });

          var googleTagScript = document.createElement('script');
          googleTagScript.async = true;
          googleTagScript.src = 'https://www.googletagmanager.com/gtag/js?id=${GOOGLE_MEASUREMENT_ID}';
          document.head.appendChild(googleTagScript);
          window.lbsAnalyticsScriptsInitialized = true;
        }
      `}
    </Script>
  );
}

/**
 * Базовые security-заголовки для всех ответов сайта.
 *
 * CSP здесь намеренно не задаётся: страницы используют инлайн-скрипты
 * гидратации Next.js и инициализации аналитики, поэтому строгая политика
 * сломает рендеринг. Её включают отдельным этапом через
 * `Content-Security-Policy-Report-Only`, чтобы сначала собрать отчёты.
 *
 * HSTS отправляется и по HTTP, но браузеры такой заголовок игнорируют —
 * он действует только на HTTPS-ответах.
 */
export const SECURITY_HEADERS = [
  {
    key: "Strict-Transport-Security",
    value: "max-age=31536000; includeSubDomains",
  },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=()",
  },
] as const;

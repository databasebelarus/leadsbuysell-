import Link from "next/link";
import { PUBLIC_HEADER_LINKS } from "@/lib/header-links";

export function HeaderFallback() {
  return (
    <header className="sticky top-0 z-40 border-b border-[var(--line)] bg-[var(--header-bg)] backdrop-blur">
      <div className="container flex min-h-16 flex-wrap items-center gap-x-3 gap-y-1 py-2">
        <Link href="/" className="flex items-center gap-2">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--brand)] text-sm font-bold text-[var(--brand-mark)]">
            LBS
          </span>
          <span className="font-[family-name:var(--font-fraunces)] text-lg font-semibold tracking-tight text-[var(--brand-name)]">
            LeadsBuySell
          </span>
        </Link>
        <nav aria-label="Основная навигация" className="flex flex-wrap items-center gap-1">
          {PUBLIC_HEADER_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="rounded-xl px-3 py-2 text-sm font-semibold text-[var(--muted)] hover:bg-[var(--hover-bg)]"
            >
              {link.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}

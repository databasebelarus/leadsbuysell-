import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Калькуляторы для работы с лидами",
  description: "Практические калькуляторы для оценки стоимости и качества лидов.",
  alternates: { canonical: "/blog/calculators" },
};

export default function CalculatorsPage() {
  return (
    <div className="container space-y-6">
      <nav aria-label="Хлебные крошки" className="text-sm text-[var(--muted)]">
        <Link href="/blog" className="hover:text-[var(--brand)]">Блог</Link>
        <span aria-hidden="true"> → </span>
        <span aria-current="page">Калькуляторы</span>
      </nav>
      <header className="space-y-3">
        <p className="text-sm font-semibold text-[var(--brand-name)]">Инструменты</p>
        <h1 className="font-[family-name:var(--font-fraunces)] text-2xl sm:text-3xl">
          Калькуляторы для работы с лидами
        </h1>
        <p className="text-[var(--muted)]">
          Простые расчёты для оценки расходов на привлечение клиентов.
        </p>
      </header>
      <article className="card-surface max-w-xl space-y-3 p-5">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--ok-soft)] text-[var(--ok)]">
            <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="9" />
              <circle cx="12" cy="12" r="5" />
              <circle cx="12" cy="12" r="1" fill="currentColor" stroke="none" />
            </svg>
          </span>
          <h2 className="font-[family-name:var(--font-fraunces)] text-xl">
            Стоимость квалифицированного лида
          </h2>
        </div>
        <p className="text-sm leading-relaxed text-[var(--muted)]">
          Узнайте, сколько стоит целевое обращение с учётом дублей, брака и недозвона.
        </p>
        <Link href="/blog/calculators/lead-cost" className="inline-block font-semibold text-[var(--brand-name)] hover:underline">
          Открыть калькулятор →
        </Link>
      </article>
      <article className="card-surface max-w-xl space-y-3 p-5">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--ok-soft)] text-[var(--ok)]">
            <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M20 13 13 20a2 2 0 0 1-2.8 0L4 13.8V4h9.8L20 10.2a2 2 0 0 1 0 2.8Z" />
              <circle cx="8.5" cy="8.5" r="1" fill="currentColor" stroke="none" />
            </svg>
          </span>
          <h2 className="font-[family-name:var(--font-fraunces)] text-xl">
            Максимальная цена лида для безубыточности
          </h2>
        </div>
        <p className="text-sm leading-relaxed text-[var(--muted)]">
          Рассчитайте предельную цену заявки по прибыли с продажи и конверсии.
        </p>
        <Link href="/blog/calculators/break-even-lead-price" className="inline-block font-semibold text-[var(--brand-name)] hover:underline">
          Открыть калькулятор →
        </Link>
      </article>
      <article className="card-surface max-w-xl space-y-3 p-5">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--ok-soft)] text-[var(--ok)]">
            <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 20h16M6 17v-4m6 4V9m6 8V5" />
              <path d="m15 7 3-3 3 3" />
            </svg>
          </span>
          <h2 className="font-[family-name:var(--font-fraunces)] text-xl">
            Сколько лидов нужно для плана продаж
          </h2>
        </div>
        <p className="text-sm leading-relaxed text-[var(--muted)]">
          Оцените количество заявок и бюджет по плану сделок и конверсии.
        </p>
        <Link href="/blog/calculators/sales-plan" className="inline-block font-semibold text-[var(--brand-name)] hover:underline">
          Открыть калькулятор →
        </Link>
      </article>
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { LeadCostCalculator } from "@/components/LeadCostCalculator";

export const metadata: Metadata = {
  title: "Калькулятор стоимости квалифицированного лида",
  description:
    "Рассчитайте стоимость целевого обращения с учётом брака, дублей и недозвона.",
  alternates: { canonical: "/blog/calculators/lead-cost" },
};

export default function LeadCostPage() {
  return (
    <div className="container space-y-6">
      <nav aria-label="Хлебные крошки" className="text-sm text-[var(--muted)]">
        <Link href="/blog" className="hover:text-[var(--brand)]">Блог</Link>
        <span aria-hidden="true"> → </span>
        <Link href="/blog/calculators" className="hover:text-[var(--brand)]">Калькуляторы</Link>
        <span aria-hidden="true"> → </span>
        <span aria-current="page">Стоимость лида</span>
      </nav>
      <header className="space-y-3">
        <p className="text-sm font-semibold text-[var(--brand-name)]">Калькулятор для покупателей лидов</p>
        <h1 className="font-[family-name:var(--font-fraunces)] text-2xl sm:text-3xl">
          Стоимость квалифицированного лида
        </h1>
        <p className="max-w-2xl leading-relaxed text-[var(--muted)]">
          Оцените, сколько стоит целевое обращение после исключения дублей,
          брака и недозвона.
        </p>
      </header>

      <LeadCostCalculator />

      <section className="space-y-3 text-sm leading-relaxed text-[var(--muted)]">
        <h2 className="font-[family-name:var(--font-fraunces)] text-xl text-[var(--ink)]">Как работает расчёт</h2>
        <p>
          Цена заявки делится на долю заявок без дублей и брака, затем на долю
          тех, до кого дозвонились, и на долю целевых обращений среди дозвонов.
          Проценты применяются последовательно.
        </p>
        <p>
          Это ориентировочная стоимость, а не цена клиента или гарантия сделки.
          Критерии квалификации лида могут отличаться в разных компаниях.
        </p>
        <Link href="/catalog" className="inline-block font-semibold text-[var(--brand-name)] hover:underline">
          Посмотреть предложения в каталоге →
        </Link>
      </section>
    </div>
  );
}

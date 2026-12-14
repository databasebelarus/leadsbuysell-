import type { Metadata } from "next";
import Link from "next/link";
import { SalesPlanCalculator } from "@/components/LeadPlanningCalculators";

const title = "Калькулятор количества лидов для плана продаж";
const description = "Рассчитайте, сколько заявок и какой бюджет нужны для плана продаж по ожидаемой конверсии.";
const canonical = "/blog/calculators/sales-plan";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical },
  openGraph: { title, description, url: canonical },
};

export default function SalesPlanPage() {
  return (
    <div className="container space-y-6">
      <nav aria-label="Хлебные крошки" className="text-sm text-[var(--muted)]">
        <Link href="/blog" className="hover:text-[var(--brand)]">Блог</Link>
        <span aria-hidden="true"> → </span>
        <Link href="/blog/calculators" className="hover:text-[var(--brand)]">Калькуляторы</Link>
        <span aria-hidden="true"> → </span>
        <span aria-current="page">Лиды для плана продаж</span>
      </nav>
      <header className="space-y-3">
        <p className="text-sm font-semibold text-[var(--brand-name)]">Калькулятор для покупателей лидов</p>
        <h1 className="font-[family-name:var(--font-fraunces)] text-2xl sm:text-3xl">
          Сколько лидов нужно для плана продаж
        </h1>
        <p className="max-w-2xl leading-relaxed text-[var(--muted)]">
          Оцените необходимое количество заявок и бюджет на их покупку.
        </p>
      </header>
      <SalesPlanCalculator />
      <section className="space-y-3 text-sm leading-relaxed text-[var(--muted)]">
        <h2 className="font-[family-name:var(--font-fraunces)] text-xl text-[var(--ink)]">Формула и пример</h2>
        <p>
          Количество лидов = план продаж / (конверсия заявок в продажи / 100).
          Результат округляется вверх до целой заявки. Бюджет = количество лидов × цена заявки.
        </p>
        <p>Например, для 10 продаж при конверсии 10% потребуется 100 заявок. При цене 1 000 ₽ бюджет составит 100 000 ₽.</p>
        <p>
          Используйте конверсию от всех купленных заявок, включая брак и недозвон.
          Бюджет не включает другие расходы, а фактическое количество продаж может отличаться от расчёта.
        </p>
        <Link href="/catalog" className="inline-block font-semibold text-[var(--brand-name)] hover:underline">
          Посмотреть предложения в каталоге →
        </Link>
      </section>
    </div>
  );
}

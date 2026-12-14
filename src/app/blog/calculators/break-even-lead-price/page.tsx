import type { Metadata } from "next";
import Link from "next/link";
import { BreakEvenLeadPriceCalculator } from "@/components/LeadPlanningCalculators";

const title = "Калькулятор максимальной цены лида";
const description = "Рассчитайте максимальную цену заявки для безубыточности по прибыли с продажи и конверсии.";
const canonical = "/blog/calculators/break-even-lead-price";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical },
  openGraph: { title, description, url: canonical },
};

export default function BreakEvenLeadPricePage() {
  return (
    <div className="container space-y-6">
      <nav aria-label="Хлебные крошки" className="text-sm text-[var(--muted)]">
        <Link href="/blog" className="hover:text-[var(--brand)]">Блог</Link>
        <span aria-hidden="true"> → </span>
        <Link href="/blog/calculators" className="hover:text-[var(--brand)]">Калькуляторы</Link>
        <span aria-hidden="true"> → </span>
        <span aria-current="page">Максимальная цена лида</span>
      </nav>
      <header className="space-y-3">
        <p className="text-sm font-semibold text-[var(--brand-name)]">Калькулятор для покупателей лидов</p>
        <h1 className="font-[family-name:var(--font-fraunces)] text-2xl sm:text-3xl">
          Максимальная цена лида для безубыточности
        </h1>
        <p className="max-w-2xl leading-relaxed text-[var(--muted)]">
          Узнайте, сколько можно заплатить за заявку, чтобы окупить её стоимость при заданной конверсии.
        </p>
      </header>
      <BreakEvenLeadPriceCalculator />
      <section className="space-y-3 text-sm leading-relaxed text-[var(--muted)]">
        <h2 className="font-[family-name:var(--font-fraunces)] text-xl text-[var(--ink)]">Формула и пример</h2>
        <p>Максимальная цена лида = прибыль с одной продажи × конверсия заявок в продажи / 100.</p>
        <p>Например, при прибыли 10 000 ₽ и конверсии 10% предельная цена заявки — 1 000 ₽.</p>
        <p>
          Учитывайте в прибыли себестоимость и другие расходы на сделку. При цене ниже
          предела возможна прибыль; на самом пределе покупка лидов лишь окупается.
          Фактический результат зависит от качества заявок и вашей конверсии.
        </p>
        <Link href="/catalog" className="inline-block font-semibold text-[var(--brand-name)] hover:underline">
          Посмотреть предложения в каталоге →
        </Link>
      </section>
    </div>
  );
}

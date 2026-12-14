"use client";

import { useState } from "react";
import { calculateBreakEvenPrice, calculateSalesPlan } from "@/lib/lead-planning";

const money = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 });
const breakEvenMoney = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2, roundingMode: "floor" });
const quantity = new Intl.NumberFormat("ru-RU");

export function BreakEvenLeadPriceCalculator() {
  const [profit, setProfit] = useState("10000");
  const [conversion, setConversion] = useState("10");
  const result = calculateBreakEvenPrice(profit, conversion);

  return (
    <div className="card-surface grid max-w-4xl gap-6 p-5 sm:p-7 md:grid-cols-2">
      <div className="grid gap-4">
        <div className="field">
          <label htmlFor="profit">Прибыль с одной продажи, ₽</label>
          <input id="profit" type="number" inputMode="decimal" min="0" step="any" value={profit} onChange={(event) => setProfit(event.target.value)} aria-describedby="profit-hint" />
          <p id="profit-hint" className="text-xs leading-relaxed text-[var(--muted)]">
            После себестоимости и других расходов на сделку, но до затрат на покупку лидов.
          </p>
        </div>
        <div className="field">
          <label htmlFor="break-even-conversion">Конверсия заявок в продажи, %</label>
          <input id="break-even-conversion" type="number" inputMode="decimal" min="0" max="100" step="any" value={conversion} onChange={(event) => setConversion(event.target.value)} aria-describedby="break-even-conversion-hint" />
          <p id="break-even-conversion-hint" className="text-xs leading-relaxed text-[var(--muted)]">
            Доля продаж от всех купленных заявок, включая нецелевые.
          </p>
        </div>
      </div>
      <div className="flex flex-col justify-center rounded-2xl bg-[var(--chip-bg)] p-5 sm:p-6">
        <p className="text-sm font-semibold">Максимальная цена заявки</p>
        <div aria-live="polite" aria-atomic="true" className="mt-3">
          {result !== null ? (
            <p className="break-words text-3xl font-bold text-[var(--brand-name)]">{breakEvenMoney.format(result)} ₽</p>
          ) : (
            <p className="text-sm text-[var(--muted)]">Введите прибыль не меньше нуля и конверсию от 0 до 100%.</p>
          )}
        </div>
        <p className="mt-4 text-sm leading-relaxed text-[var(--muted)]">
          Для безубыточности при указанных условиях. Результат округлён вниз до копеек.
        </p>
      </div>
    </div>
  );
}

export function SalesPlanCalculator() {
  const [sales, setSales] = useState("10");
  const [conversion, setConversion] = useState("10");
  const [price, setPrice] = useState("1000");
  const result = calculateSalesPlan(sales, conversion, price);

  return (
    <div className="card-surface grid max-w-4xl gap-6 p-5 sm:p-7 md:grid-cols-2">
      <div className="grid gap-4">
        <div className="field">
          <label htmlFor="sales-plan-target">План продаж, шт.</label>
          <input id="sales-plan-target" type="number" inputMode="numeric" min="0" step="1" value={sales} onChange={(event) => setSales(event.target.value)} aria-describedby="sales-plan-target-hint" />
          <p id="sales-plan-target-hint" className="text-xs leading-relaxed text-[var(--muted)]">Желаемое количество сделок.</p>
        </div>
        <div className="field">
          <label htmlFor="sales-plan-conversion">Конверсия заявок в продажи, %</label>
          <input id="sales-plan-conversion" type="number" inputMode="decimal" min="0" max="100" step="any" value={conversion} onChange={(event) => setConversion(event.target.value)} aria-describedby="sales-plan-conversion-hint" />
          <p id="sales-plan-conversion-hint" className="text-xs leading-relaxed text-[var(--muted)]">Доля продаж от всех купленных заявок.</p>
        </div>
        <div className="field">
          <label htmlFor="sales-plan-price">Цена одной заявки, ₽</label>
          <input id="sales-plan-price" type="number" inputMode="decimal" min="0" step="any" value={price} onChange={(event) => setPrice(event.target.value)} />
        </div>
      </div>
      <div className="flex flex-col justify-center rounded-2xl bg-[var(--chip-bg)] p-5 sm:p-6">
        <div aria-live="polite" aria-atomic="true">
          {result.status === "ok" ? (
            <div className="space-y-4">
              <div>
                <p className="text-sm font-semibold">Понадобится заявок</p>
                <p className="mt-1 break-words text-3xl font-bold text-[var(--brand-name)]">{quantity.format(result.leads)}</p>
              </div>
              <div>
                <p className="text-sm font-semibold">Бюджет на покупку заявок</p>
                <p className="mt-1 break-words text-2xl font-bold text-[var(--brand-name)]">{money.format(result.budget)} ₽</p>
              </div>
            </div>
          ) : (
            <p className="text-sm leading-relaxed text-[var(--muted)]">
              {result.status === "no-conversion"
                ? "При нулевой конверсии получить продажи невозможно."
                : "Введите целое число продаж и цену не меньше нуля, а конверсию — от 0 до 100%."}
            </p>
          )}
        </div>
        <p className="mt-4 text-sm leading-relaxed text-[var(--muted)]">Это ориентир, а не гарантия результата.</p>
      </div>
    </div>
  );
}

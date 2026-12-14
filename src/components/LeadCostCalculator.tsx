"use client";

import { useState } from "react";
import { calculateLeadCost } from "@/lib/lead-cost";

const fields = [
  { key: "price", label: "Цена сырой заявки, ₽", hint: "Стоимость одной полученной заявки." },
  { key: "defects", label: "Дубли и брак, %", hint: "Доля от всех полученных заявок." },
  { key: "unreachable", label: "Недозвон, %", hint: "Доля среди заявок, оставшихся после исключения дублей и брака." },
  { key: "qualified", label: "Целевые обращения, %", hint: "Доля среди тех, до кого дозвонились." },
] as const;

export function LeadCostCalculator() {
  const [values, setValues] = useState({
    price: "1000",
    defects: "20",
    unreachable: "25",
    qualified: "50",
  });
  const result = calculateLeadCost(values.price, values.defects, values.unreachable, values.qualified);

  return (
    <div className="card-surface grid max-w-4xl gap-6 p-5 sm:p-7 md:grid-cols-2">
      <div className="grid gap-4">
        {fields.map((field) => (
          <div className="field" key={field.key}>
            <label htmlFor={`lead-cost-${field.key}`}>{field.label}</label>
            <input
              id={`lead-cost-${field.key}`}
              type="number"
              inputMode="decimal"
              min="0"
              max={field.key === "price" ? undefined : "100"}
              step="any"
              value={values[field.key]}
              onChange={(event) => setValues({ ...values, [field.key]: event.target.value })}
              aria-describedby={`lead-cost-${field.key}-hint`}
            />
            <p id={`lead-cost-${field.key}-hint`} className="text-xs leading-relaxed text-[var(--muted)]">
              {field.hint}
            </p>
          </div>
        ))}
      </div>
      <div className="flex flex-col justify-center rounded-2xl bg-[var(--chip-bg)] p-5 sm:p-6">
        <p className="text-sm font-semibold">Стоимость целевого обращения</p>
        <div aria-live="polite" aria-atomic="true" className="mt-3">
          {result.status === "ok" ? (
            <p className="break-words text-3xl font-bold text-[var(--brand-name)]">
              {new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(result.cost)} ₽
            </p>
          ) : (
            <p className="text-sm leading-relaxed text-[var(--muted)]">
              {result.status === "no-leads"
                ? "При таких значениях целевых обращений нет, поэтому рассчитать стоимость невозможно."
                : "Введите стоимость не меньше нуля и проценты от 0 до 100."}
            </p>
          )}
        </div>
        <p className="mt-4 text-sm leading-relaxed text-[var(--muted)]">
          Расчёт приблизительный и зависит от введённых вами данных.
        </p>
      </div>
    </div>
  );
}

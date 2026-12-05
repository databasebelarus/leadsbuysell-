"use client";

import type { Category } from "@/lib/types";
import { LocationPicker } from "./LocationPicker";

export type CatalogFilterState = {
  type: "" | "buy" | "sell";
  categoryId: string;
  locations: string[];
  q: string;
};

type Props = {
  categories: Category[];
  value: CatalogFilterState;
  onChange: (next: CatalogFilterState) => void;
};

export function CatalogFilters({ categories, value, onChange }: Props) {
  return (
    <section className="card-surface p-4">
      <div className="mb-3 flex flex-wrap gap-2">
        {(
          [
            ["", "Все"],
            ["buy", "Куплю"],
            ["sell", "Продам"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key || "all"}
            type="button"
            className={`btn min-h-11 ${
              value.type === key ? "btn-primary" : "btn-secondary"
            }`}
            onClick={() => onChange({ ...value, type: key })}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="grid gap-3 md:grid-cols-[1fr_1fr]">
        <div className="field">
          <label htmlFor="category">Категория</label>
          <select
            id="category"
            value={value.categoryId}
            onChange={(e) => onChange({ ...value, categoryId: e.target.value })}
          >
            <option value="">Все разделы</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="q">Поиск</label>
          <input
            id="q"
            value={value.q}
            onChange={(e) => onChange({ ...value, q: e.target.value })}
            placeholder="Ключевые слова…"
          />
        </div>
      </div>

      <div className="mt-3 space-y-2">
        <p className="text-sm font-semibold">
          Геопозиция лидов (можно выбрать несколько стран)
        </p>
        <LocationPicker
          value={value.locations}
          onChange={(locations) => onChange({ ...value, locations })}
        />
      </div>
    </section>
  );
}

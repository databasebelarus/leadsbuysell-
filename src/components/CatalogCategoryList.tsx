"use client";

import { useState } from "react";
import Link from "next/link";

type CatalogCategory = {
  id: number;
  name: string;
  slug: string;
  listingCount: number;
};

type Props = {
  categories: CatalogCategory[];
};

function getListingCountLabel(count: number) {
  const tens = count % 100;
  const units = count % 10;

  if (tens >= 11 && tens <= 14) return `${count} объявлений`;
  if (units === 1) return `${count} объявление`;
  if (units >= 2 && units <= 4) return `${count} объявления`;
  return `${count} объявлений`;
}

export function CatalogCategoryList({ categories }: Props) {
  const [query, setQuery] = useState("");
  const normalizedQuery = query.trim().toLocaleLowerCase("ru");
  const filteredCategories = categories.filter((category) =>
    category.name.toLocaleLowerCase("ru").includes(normalizedQuery),
  );

  return (
    <div className="space-y-4">
      <div className="field max-w-xl">
        <label htmlFor="catalog-search">Поиск по разделам каталога</label>
        <input
          id="catalog-search"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Например, недвижимость"
          autoComplete="off"
        />
      </div>

      <p className="text-sm text-[var(--muted)]" aria-live="polite">
        Найдено разделов: {filteredCategories.length}
      </p>

      {filteredCategories.length > 0 ? (
        <nav
          aria-label="Разделы каталога"
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
        >
          {filteredCategories.map((category) => (
            <Link
              key={category.id}
              href={`/categories/${category.slug}`}
              className="card-surface flex min-h-16 items-center justify-between gap-3 p-4 transition hover:border-[var(--brand)] hover:bg-[var(--hover-bg)]"
            >
              <span className="font-semibold">{category.name}</span>
              <span
                className="shrink-0 rounded-full bg-[var(--brand-soft)] px-3 py-1 text-sm font-semibold text-[var(--brand-dark)]"
                aria-label={getListingCountLabel(category.listingCount)}
              >
                {getListingCountLabel(category.listingCount)}
              </span>
            </Link>
          ))}
        </nav>
      ) : (
        <p className="card-surface p-5 text-[var(--muted)]">
          Разделы не найдены. Измените поисковый запрос.
        </p>
      )}
    </div>
  );
}

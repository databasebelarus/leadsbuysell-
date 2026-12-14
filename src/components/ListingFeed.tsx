"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { readJsonResponse } from "@/lib/client-json";
import type { Category, Listing } from "@/lib/types";
import { CatalogFilters, type CatalogFilterState } from "./CatalogFilters";
import { ListingCard } from "./ListingCard";

const PAGE_SIZE = 12;

function buildQuery(filters: CatalogFilterState, offset: number) {
  const params = new URLSearchParams();
  params.set("limit", String(PAGE_SIZE));
  params.set("offset", String(offset));
  if (filters.type) params.set("type", filters.type);
  if (filters.categoryId) params.set("category_id", filters.categoryId);
  if (filters.q.trim()) params.set("q", filters.q.trim());
  for (const loc of filters.locations) params.append("locations", loc);
  return params.toString();
}

export function ListingFeed({
  categories,
  isAdmin = false,
  initialType,
  initialListings,
  initialHasMore,
  children,
}: {
  categories: Category[];
  isAdmin?: boolean;
  initialType: CatalogFilterState["type"];
  initialListings: Listing[];
  initialHasMore: boolean;
  children?: ReactNode;
}) {
  const [filters, setFilters] = useState<CatalogFilterState>({
    type: initialType,
    categoryId: "",
    locations: [],
    q: "",
  });
  const [items, setItems] = useState<Listing[]>(initialListings);
  const [offset, setOffset] = useState(initialListings.length);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const loadingRef = useRef(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestSequenceRef = useRef(0);
  const requestControllerRef = useRef<AbortController | null>(null);
  const initialFiltersRef = useRef(filters);
  const appliedFiltersRef = useRef(filters);

  function changeFilters(next: CatalogFilterState) {
    if (next.type !== filters.type) {
      const url = new URL(window.location.href);
      if (next.type) url.searchParams.set("type", next.type);
      else url.searchParams.delete("type");
      window.history.replaceState(null, "", url);
    }
    setFilters(next);
  }

  const load = useCallback(
    async (nextOffset: number, reset: boolean, currentFilters: CatalogFilterState) => {
      if (loadingRef.current) return;
      loadingRef.current = true;
      if (reset) appliedFiltersRef.current = currentFilters;
      const requestSequence = requestSequenceRef.current;
      const controller = new AbortController();
      requestControllerRef.current = controller;
      setLoading(true);
      setError("");
      try {
        let res: Response;
        try {
          res = await fetch(
            `/api/listings?${buildQuery(currentFilters, nextOffset)}`,
            { signal: controller.signal },
          );
        } catch (e) {
          if (controller.signal.aborted) throw e;
          throw new Error("Не удалось загрузить объявления. Проверьте соединение.");
        }
        const data = await readJsonResponse(res, "Не удалось загрузить объявления");
        if (
          typeof data !== "object" || data === null ||
          !("items" in data) || !Array.isArray(data.items) ||
          !("hasMore" in data) || typeof data.hasMore !== "boolean"
        ) {
          throw new Error("Получен некорректный ответ при загрузке объявлений");
        }
        const newItems: Listing[] = data.items;
        const more = data.hasMore;
        if (requestSequence !== requestSequenceRef.current) return;
        setItems((prev) => (reset ? newItems : [...prev, ...newItems]));
        setOffset(nextOffset + newItems.length);
        setHasMore(more);
      } catch (e) {
        if (
          requestSequence === requestSequenceRef.current &&
          !(e instanceof DOMException && e.name === "AbortError")
        ) {
          setError(e instanceof Error ? e.message : "Ошибка загрузки");
        }
      } finally {
        if (requestSequence === requestSequenceRef.current) {
          setLoading(false);
          loadingRef.current = false;
          requestControllerRef.current = null;
        }
      }
    },
    [],
  );

  const refreshFeed = useCallback(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    requestSequenceRef.current += 1;
    requestControllerRef.current?.abort();
    requestControllerRef.current = null;
    loadingRef.current = false;
    setItems([]);
    setOffset(0);
    setOffset(0);
    setHasMore(true);
    void load(0, true, filters);
  }, [filters, load]);

  useEffect(() => {
    if (filters === initialFiltersRef.current) return;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      requestSequenceRef.current += 1;
      requestControllerRef.current?.abort();
      requestControllerRef.current = null;
      loadingRef.current = false;
      setItems([]);
      setOffset(0);
      setHasMore(true);
      setLoading(true);
      void load(0, true, filters);
    }, 250);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [filters, load]);

  useEffect(() => {
    const node = sentinelRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (
          entries[0]?.isIntersecting &&
          filters === appliedFiltersRef.current &&
          hasMore && !error && !loading && !loadingRef.current
        ) {
          void load(offset, false, filters);
        }
      },
      { rootMargin: "240px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [error, filters, hasMore, load, loading, offset]);

  return (
    <div id="listings" className="scroll-mt-24 space-y-5">
      <CatalogFilters
        categories={categories}
        value={filters}
        onChange={changeFilters}
      />

      {children}

      {error && (
        <div role="alert" className="rounded-xl bg-[var(--danger-soft)] px-3 py-2 text-sm text-[var(--danger)]">
          <p>{error}</p>
          <button type="button" className="mt-2 underline" onClick={() => void load(offset, items.length === 0, filters)}>
            Попробовать ещё раз
          </button>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {items.map((listing) => (
          <ListingCard
            key={listing.id}
            listing={listing}
            isAdmin={isAdmin}
            onAdminAction={refreshFeed}
          />
        ))}
      </div>

      {!loading && !error && items.length === 0 && (
        <p className="card-surface p-6 text-center text-[var(--muted)]">
          Объявлений по выбранным фильтрам пока нет.
        </p>
      )}

      <div ref={sentinelRef} className="py-4 text-center text-sm text-[var(--muted)]">
        {loading ? (
          <div className="mx-auto h-8 w-40 skeleton" />
        ) : hasMore ? (
          "Прокрутите ниже для подгрузки…"
        ) : items.length > 0 ? (
          "Это все объявления"
        ) : null}
      </div>
    </div>
  );
}

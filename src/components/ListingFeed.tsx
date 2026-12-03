"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import type { Category, Listing } from "@/lib/types";
import { CatalogFilters, type CatalogFilterState } from "./CatalogFilters";
import { ListingCard } from "./ListingCard";

const PAGE_SIZE = 12;

function buildQuery(filters: CatalogFilterState, offset: number) {
  const params = new URLSearchParams();
  params.set("limit", String(PAGE_SIZE));
  params.set("offset", String(offset));
  params.set("is_paid_placement", "false");
  if (filters.type) params.set("type", filters.type);
  if (filters.categoryId) params.set("category_id", filters.categoryId);
  if (filters.q.trim()) params.set("q", filters.q.trim());
  for (const loc of filters.locations) params.append("locations", loc);
  return params.toString();
}

export function ListingFeed({
  categories,
  isAdmin = false,
}: {
  categories: Category[];
  isAdmin?: boolean;
}) {
  const [filters, setFilters] = useState<CatalogFilterState>({
    type: "",
    categoryId: "",
    locations: [],
    q: "",
  });
  const [items, setItems] = useState<Listing[]>([]);
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [, startTransition] = useTransition();
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const loadingRef = useRef(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestSequenceRef = useRef(0);
  const requestControllerRef = useRef<AbortController | null>(null);

  const load = useCallback(
    async (nextOffset: number, reset: boolean, currentFilters: CatalogFilterState) => {
      if (loadingRef.current) return;
      loadingRef.current = true;
      const requestSequence = requestSequenceRef.current;
      const controller = new AbortController();
      requestControllerRef.current = controller;
      setLoading(true);
      setError("");
      try {
        const res = await fetch(
          `/api/listings?${buildQuery(currentFilters, nextOffset)}`,
          { signal: controller.signal },
        );
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Ошибка загрузки");
        startTransition(() => {
          if (requestSequence !== requestSequenceRef.current) return;
          setItems((prev) => (reset ? data.items : [...prev, ...data.items]));
          setOffset(nextOffset + data.items.length);
          setHasMore(Boolean(data.hasMore));
        });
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
    setHasMore(true);
    void load(0, true, filters);
  }, [filters, load]);

  useEffect(() => {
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
        if (entries[0]?.isIntersecting && hasMore && !loadingRef.current) {
          void load(offset, false, filters);
        }
      },
      { rootMargin: "240px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [filters, hasMore, load, offset]);

  return (
    <div className="space-y-5">
      <CatalogFilters
        categories={categories}
        value={filters}
        onChange={setFilters}
      />

      {error && (
        <p className="rounded-xl bg-[var(--danger-soft)] px-3 py-2 text-sm text-[var(--danger)]">
          {error}
        </p>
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

      {!loading && items.length === 0 && (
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

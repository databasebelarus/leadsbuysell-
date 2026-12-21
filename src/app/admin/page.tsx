"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ListingBumpControl } from "@/components/ListingBumpControl";
import { BlogAdmin } from "@/components/BlogAdmin";
import { SiteAnnouncementAdmin } from "@/components/SiteAnnouncementAdmin";
import { TelegramPublishingAdmin } from "@/components/TelegramPublishingAdmin";
import { PaidServiceSettingsAdmin } from "@/components/PaidServiceSettingsAdmin";
import { UserReportsAdmin } from "@/components/UserReportsAdmin";
import { TelegramListingControl } from "@/components/TelegramListingControl";
import { StatusBadge, TypeBadge } from "@/components/StatusBadge";
import { fetchSessionUser } from "@/lib/client-session";
import { formatCountryCode, formatDate, formatDateTime } from "@/lib/format";
import { PlacementTimerChip } from "@/components/PlacementTimerChip";
import { isPaidPlacementActive } from "@/lib/paid-placement";
import { formatServicePrice } from "@/lib/paid-service-pricing";
import type { Category, Listing, SessionUser } from "@/lib/types";

type Tab =
  | "listings-pending"
  | "listings-all"
  | "categories"
  | "users"
  | "blog"
  | "announcement"
  | "paid-services"
  | "telegram"
  | "reports";
type AllListingsFilter = "all" | Listing["status"] | "placement";
type UserSortKey = "created" | "name" | "online" | "lastLogin" | "reports" | "listings";
type SortDirection = "asc" | "desc";
type AdminUser = {
  id: number;
  name: string;
  email: string;
  isBlocked: boolean;
  createdAt: string;
  emailVerifiedAt: string | null;
  lastLoginAt: string | null;
  lastLoginIp: string | null;
  lastLoginCountry: string | null;
  isOnline: boolean;
  balanceMinor: number;
  _count: {
    listings: number;
    reportsFiled: number;
    reportsReceived: number;
  };
};

const USERS_PAGE_SIZE = 50;
const LISTINGS_SEARCH_PAGE_SIZE = 50;

type ListingSearchResult = {
  key: string;
  items: Listing[];
  total: number;
  hasMore: boolean;
  error?: string;
};

export default function AdminPage() {
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [tab, setTab] = useState<Tab>("listings-pending");
  const [pending, setPending] = useState<Listing[]>([]);
  const [pendingListingsTotal, setPendingListingsTotal] = useState(0);
  const [allListings, setAllListings] = useState<Listing[]>([]);
  const [allListingsTotal, setAllListingsTotal] = useState(0);
  const [approvedListings, setApprovedListings] = useState<Listing[]>([]);
  const [approvedListingsTotal, setApprovedListingsTotal] = useState(0);
  const [rejectedListings, setRejectedListings] = useState<Listing[]>([]);
  const [rejectedListingsTotal, setRejectedListingsTotal] = useState(0);
  const [placementListings, setPlacementListings] = useState<Listing[]>([]);
  const [placementListingsTotal, setPlacementListingsTotal] = useState(0);
  const [allListingsFilter, setAllListingsFilter] =
    useState<AllListingsFilter>("all");
  const [listingSearch, setListingSearch] = useState("");
  const [listingSearchPage, setListingSearchPage] = useState(0);
  const [listingSearchRevision, setListingSearchRevision] = useState(0);
  const [listingSearchResult, setListingSearchResult] =
    useState<ListingSearchResult | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [activeListingsTotal, setActiveListingsTotal] = useState(0);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [usersTotal, setUsersTotal] = useState(0);
  const [usersPage, setUsersPage] = useState(0);
  const [userSearch, setUserSearch] = useState("");
  const [userSort, setUserSort] = useState<UserSortKey>("created");
  const [userSortDirection, setUserSortDirection] = useState<SortDirection>("desc");
  const [categoryName, setCategoryName] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [updatingPlacementId, setUpdatingPlacementId] = useState<number | null>(
    null,
  );
  const [updatingUserId, setUpdatingUserId] = useState<number | null>(null);
  const [deletingUserId, setDeletingUserId] = useState<number | null>(null);

  const reloadUsers = useCallback(async () => {
    const params = new URLSearchParams({
      limit: String(USERS_PAGE_SIZE),
      offset: String(usersPage * USERS_PAGE_SIZE),
      search: userSearch,
      sort: userSort,
      direction: userSortDirection,
    });
    try {
      const response = await fetch(`/api/admin/users?${params}`);
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "Не удалось загрузить пользователей");
        return;
      }
      setUsers(data.users ?? []);
      setUsersTotal(data.total ?? 0);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Не удалось загрузить пользователей",
      );
    }
  }, [userSearch, usersPage, userSort, userSortDirection]);

  function changeUserSort(sort: Exclude<UserSortKey, "created"> | "created") {
    if (userSort === sort) {
      setUserSortDirection((direction) => direction === "asc" ? "desc" : "asc");
    } else {
      setUserSort(sort);
      setUserSortDirection("asc");
    }
    setUsersPage(0);
  }

  const reload = useCallback(async () => {
    const me = await fetchSessionUser();
    if (!me || me.role !== "admin") {
      router.replace("/login");
      return;
    }
    setUser(me);

    const [p, a, approved, rejected, active, c, placement] = await Promise.all([
      fetch("/api/admin/listings?status=pending&limit=50").then((res) => res.json()),
      fetch("/api/admin/listings?limit=50").then((res) => res.json()),
      fetch("/api/admin/listings?status=approved&limit=50").then((res) =>
        res.json(),
      ),
      fetch("/api/admin/listings?status=rejected&limit=50").then((res) =>
        res.json(),
      ),
      fetch(
        "/api/admin/listings?status=approved&isPaused=false&limit=1",
      ).then((res) => res.json()),
      fetch("/api/categories").then((res) => res.json()),
      fetch("/api/admin/listings?inPlacementBlock=true&limit=50").then((res) =>
        res.json(),
      ),
    ]);
    setPending(p.items ?? []);
    setPendingListingsTotal(p.total ?? 0);
    setAllListings(a.items ?? []);
    setAllListingsTotal(a.total ?? 0);
    setApprovedListings(approved.items ?? []);
    setApprovedListingsTotal(approved.total ?? 0);
    setRejectedListings(rejected.items ?? []);
    setRejectedListingsTotal(rejected.total ?? 0);
    setPlacementListings(placement.items ?? []);
    setPlacementListingsTotal(placement.total ?? 0);
    setActiveListingsTotal(active.total ?? 0);
    setCategories(c.categories ?? []);
    setListingSearchRevision((revision) => revision + 1);
    setLoading(false);
  }, [router]);

  useEffect(() => {
    void Promise.resolve().then(reload);
  }, [reload]);

  useEffect(() => {
    if (user?.role === "admin") {
      void Promise.resolve().then(reloadUsers);
    }
  }, [reloadUsers, user]);

  const listingSearchQuery = listingSearch.trim();
  const listingSearchKey = JSON.stringify([
    listingSearchQuery,
    allListingsFilter,
    listingSearchPage,
    listingSearchRevision,
  ]);
  useEffect(() => {
    if (user?.role !== "admin" || tab !== "listings-all" || !listingSearchQuery) return;

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({
          q: listingSearchQuery,
          limit: String(LISTINGS_SEARCH_PAGE_SIZE),
          offset: String(listingSearchPage * LISTINGS_SEARCH_PAGE_SIZE),
        });
        if (allListingsFilter === "placement") params.set("inPlacementBlock", "true");
        else if (allListingsFilter !== "all") params.set("status", allListingsFilter);
        const response = await fetch(`/api/admin/listings?${params}`, {
          signal: controller.signal,
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Не удалось выполнить поиск объявлений");
        if (!controller.signal.aborted) {
          setListingSearchResult({
            key: listingSearchKey,
            items: data.items,
            total: data.total,
            hasMore: data.hasMore,
          });
        }
      } catch (e) {
        if (!controller.signal.aborted) {
          setListingSearchResult({
            key: listingSearchKey,
            items: [],
            total: 0,
            hasMore: false,
            error: e instanceof Error ? e.message : "Не удалось выполнить поиск объявлений",
          });
        }
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [allListingsFilter, listingSearchKey, listingSearchPage, listingSearchQuery, tab, user?.role]);

  useEffect(() => {
    if (user?.role !== "admin" || tab !== "users") return;

    const intervalId = window.setInterval(() => {
      void reloadUsers();
    }, 60_000);

    return () => window.clearInterval(intervalId);
  }, [reloadUsers, tab, user?.role]);

  const allListingsByFilter: Record<AllListingsFilter, Listing[]> = {
    all: allListings,
    approved: approvedListings,
    rejected: rejectedListings,
    pending,
    placement: placementListings,
  };
  const currentSearchResult =
    listingSearchResult?.key === listingSearchKey ? listingSearchResult : null;
  const filteredAllListings = listingSearchQuery
    ? currentSearchResult?.items ?? []
    : allListingsByFilter[allListingsFilter];
  const allListingFilters: {
    status: AllListingsFilter;
    label: string;
    count: number;
  }[] = [
    { status: "all", label: "Все объявления", count: allListingsTotal },
    {
      status: "approved",
      label: "Опубликовано",
      count: approvedListingsTotal,
    },
    {
      status: "rejected",
      label: "Отклонено",
      count: rejectedListingsTotal,
    },
    {
      status: "pending",
      label: "На модерации",
      count: pendingListingsTotal,
    },
    {
      status: "placement",
      label: "В рекламном блоке",
      count: placementListingsTotal,
    },
  ];

  async function moderateListing(id: number, status: "approved" | "rejected") {
    let rejectionReason: string | null = null;
    if (status === "rejected") {
      rejectionReason = prompt("Причина отклонения")?.trim() || null;
      if (!rejectionReason) return;
    }
    const res = await fetch(`/api/admin/listings/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, rejectionReason }),
    });
    if (!res.ok) {
      const data = await res.json();
      setError(data.error || "Ошибка модерации");
      return;
    }
    await reload();
  }

  async function deleteListing(id: number) {
    if (!confirm("Удалить объявление? Оставшийся оплаченный срок размещения будет потерян.")) return;
    try {
      const response = await fetch(`/api/admin/listings/${id}`, { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Не удалось удалить объявление");
      await reload();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Не удалось удалить объявление");
    }
  }

  async function setPaidPlacement(
    id: number,
    isPaidPlacement: boolean,
    durationDays?: number | null,
  ) {
    setError("");
    setUpdatingPlacementId(id);
    try {
      const res = await fetch(`/api/admin/listings/${id}/paid-placement`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isPaidPlacement, durationDays }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Не удалось изменить рекламное размещение");
        return;
      }
      await reload();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Не удалось изменить рекламное размещение",
      );
    } finally {
      setUpdatingPlacementId(null);
    }
  }

  async function unpublish(id: number) {
    await moderateListing(id, "rejected");
  }

  async function createCategory(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const res = await fetch("/api/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: categoryName }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Не удалось создать");
      return;
    }
    setCategoryName("");
    await reload();
  }

  async function renameCategory(id: number, current: string) {
    const name = prompt("Новое название", current)?.trim();
    if (!name) return;
    const res = await fetch(`/api/categories/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Не удалось переименовать");
      return;
    }
    await reload();
  }

  async function removeCategory(id: number, listingsCount: number) {
    if (listingsCount > 0) {
      alert(
        `К категории привязано ${listingsCount} объявлений. Сначала перенесите или удалите их.`,
      );
      return;
    }
    if (!confirm("Удалить категорию?")) return;
    const res = await fetch(`/api/categories/${id}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Не удалось удалить");
      return;
    }
    await reload();
  }

  async function setUserBlocked(target: AdminUser) {
    const isBlocked = !target.isBlocked;
    const action = isBlocked ? "Блок" : "Разблок";
    const details = isBlocked
      ? "Пользователь потеряет доступ к аккаунту, объявления останутся на сайте."
      : "Пользователь снова сможет войти в аккаунт.";
    if (!confirm(`${action} аккаунт ${target.email}?\n\n${details}`)) return;

    setError("");
    setUpdatingUserId(target.id);
    try {
      const res = await fetch(`/api/admin/users/${target.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isBlocked }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Не удалось изменить статус пользователя");
        return;
      }
      await reloadUsers();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Не удалось изменить статус пользователя",
      );
    } finally {
      setUpdatingUserId(null);
    }
  }

  async function deleteUser(target: AdminUser) {
    const plural = new Intl.PluralRules("ru-RU").select(target._count.listings);
    const listingWord =
      plural === "one"
        ? "объявление"
        : plural === "few"
          ? "объявления"
          : "объявлений";
    if (
      !confirm(
        `Удалить аккаунт ${target.email}?\n\nАккаунт и ${target._count.listings} ${listingWord} будут удалены без возможности восстановления.`,
      )
    ) {
      return;
    }

    setError("");
    setDeletingUserId(target.id);
    try {
      const res = await fetch(`/api/admin/users/${target.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Не удалось удалить пользователя");
        return;
      }
      await reloadUsers();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Не удалось удалить пользователя",
      );
    } finally {
      setDeletingUserId(null);
    }
  }

  if (loading) {
    return (
      <div className="container">
        <div className="skeleton h-40 w-full" />
      </div>
    );
  }

  return (
    <div className="container space-y-5">
      <section>
        <h1 className="font-[family-name:var(--font-fraunces)] text-3xl sm:text-4xl">
          Админ-панель
        </h1>
        <p className="mt-1 text-[var(--muted)]">
          {user?.name} · модерация объявлений и категорий
        </p>
        <p className="mt-1 text-sm font-medium">
          Активных объявлений в базе: {activeListingsTotal}
        </p>
      </section>

      <div className="flex flex-wrap gap-2">
        {(
          [
            ["listings-pending", "Очередь объявлений"],
            ["listings-all", "Все объявления"],
            ["categories", "Категории"],
            ["users", "Пользователи"],
            ["blog", "Блог"],
            ["announcement", "Уведомление"],
            ["paid-services", "Цены услуг"],
            ["telegram", "Telegram"],
            ["reports", "Жалобы"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={`btn ${tab === key ? "btn-primary" : "btn-secondary"}`}
            onClick={() => setTab(key)}
          >
            {label}
            {key === "listings-pending" && (
              <span
                className={`ml-1 inline-flex min-w-6 items-center justify-center rounded-full px-2 py-0.5 text-xs font-bold ${
                  tab === key
                    ? "bg-white/20"
                    : "bg-[var(--brand-soft)] text-[var(--brand)]"
                }`}
              >
                {pendingListingsTotal}
              </span>
            )}
          </button>
        ))}
      </div>

      {error && (
        <p className="rounded-xl bg-[var(--danger-soft)] px-3 py-2 text-sm text-[var(--danger)]">
          {error}
        </p>
      )}

      {tab === "listings-pending" && (
        <div className="space-y-3">
          {pending.map((listing) => (
            <AdminListingCard
              key={listing.id}
              listing={listing}
              onApprove={() => void moderateListing(listing.id, "approved")}
              onReject={() => void moderateListing(listing.id, "rejected")}
              onDelete={() => void deleteListing(listing.id)}
            />
          ))}
          {!pending.length && (
            <p className="card-surface p-4 text-[var(--muted)]">Очередь пуста</p>
          )}
        </div>
      )}

      {tab === "listings-all" && (
        <div className="space-y-4">
          <div
            className="flex flex-wrap gap-2"
            role="group"
            aria-label="Фильтр всех объявлений по статусу"
          >
            {allListingFilters.map((filter) => (
              <button
                key={filter.status}
                type="button"
                className={`btn ${
                  allListingsFilter === filter.status
                    ? "btn-primary"
                    : "btn-secondary"
                }`}
                aria-pressed={allListingsFilter === filter.status}
                onClick={() => {
                  setAllListingsFilter(filter.status);
                  setListingSearchPage(0);
                }}
              >
                {filter.label} <span>({filter.count})</span>
              </button>
            ))}
          </div>
          <input
            type="search"
            className="min-h-11 w-full rounded-xl border border-[var(--line)] px-3 sm:max-w-md"
            value={listingSearch}
            onChange={(e) => {
              setListingSearch(e.target.value);
              setListingSearchPage(0);
            }}
            placeholder="Поиск по заголовку и тексту"
            aria-label="Поиск объявлений по заголовку и тексту"
          />
          {listingSearchQuery && (
            <p
              className={`text-sm ${currentSearchResult?.error ? "text-[var(--danger)]" : "text-[var(--muted)]"}`}
              role={currentSearchResult?.error ? "alert" : "status"}
            >
              {!currentSearchResult
                ? "Поиск объявлений…"
                : currentSearchResult.error
                  ? currentSearchResult.error
                  : `Найдено объявлений: ${currentSearchResult.total}`}
            </p>
          )}
          <div className="space-y-3">
            {filteredAllListings.map((listing) => (
              <AdminListingCard
                key={listing.id}
                listing={listing}
                showStatus
                onApprove={
                  listing.status !== "approved"
                    ? () => void moderateListing(listing.id, "approved")
                    : undefined
                }
                onReject={
                  listing.status === "approved"
                    ? listing.isPaused
                      ? undefined
                      : () => void unpublish(listing.id)
                    : () => void moderateListing(listing.id, "rejected")
                }
                rejectLabel={
                  listing.status === "approved"
                    ? "Снять с публикации"
                    : "Отклонить"
                }
                isUpdatingPlacement={updatingPlacementId === listing.id}
                onTogglePaidPlacement={
                  listing.status === "approved"
                    ? (durationDays) =>
                        void setPaidPlacement(
                          listing.id,
                          !isPaidPlacementActive(listing),
                          durationDays,
                        )
                    : undefined
                }
                onDelete={() => void deleteListing(listing.id)}
                onBumped={() => void reload()}
                showTelegramAction
              />
            ))}
            {!filteredAllListings.length &&
              (!listingSearchQuery || (currentSearchResult && !currentSearchResult.error)) && (
                <p className="card-surface p-4 text-[var(--muted)]">
                  {listingSearchQuery ? "Объявления не найдены" : "Нет объявлений в выбранном разделе"}
                </p>
              )}
          </div>
          {listingSearchQuery && currentSearchResult && !currentSearchResult.error &&
            (listingSearchPage > 0 || currentSearchResult.hasMore) && (
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={listingSearchPage === 0}
                  onClick={() => setListingSearchPage((page) => page - 1)}
                >
                  Назад
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={!currentSearchResult.hasMore}
                  onClick={() => setListingSearchPage((page) => page + 1)}
                >
                  Далее
                </button>
              </div>
            )}
        </div>
      )}

      {tab === "categories" && (
        <div className="space-y-4">
          <form onSubmit={createCategory} className="card-surface flex flex-col gap-3 p-4 sm:flex-row">
            <input
              className="min-h-11 flex-1 rounded-xl border border-[var(--line)] px-3"
              value={categoryName}
              onChange={(e) => setCategoryName(e.target.value)}
              placeholder="Название нового раздела"
              required
            />
            <button type="submit" className="btn btn-primary">
              Создать
            </button>
          </form>
          <div className="space-y-2">
            {categories.map((c) => (
              <div
                key={c.id}
                className="card-surface flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="font-semibold">{c.name}</p>
                  <p className="text-sm text-[var(--muted)]">
                    slug: {c.slug} · объявлений: {c._count?.listings ?? 0}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => void renameCategory(c.id, c.name)}
                  >
                    Переименовать
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger"
                    onClick={() => void removeCategory(c.id, c._count?.listings ?? 0)}
                  >
                    Удалить
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "users" && (
        <section className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <input
              type="search"
              className="min-h-11 w-full rounded-xl border border-[var(--line)] px-3 sm:max-w-md"
              value={userSearch}
              onChange={(e) => {
                setUserSearch(e.target.value);
                setUsersPage(0);
              }}
              placeholder="Найти по имени или email"
              aria-label="Поиск пользователей"
            />
            <p className="text-sm text-[var(--muted)] sm:ml-auto">
              Всего пользователей: {usersTotal}
            </p>
          </div>
          <div className="card-surface overflow-hidden">
            <table className="w-full table-fixed text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--line)] text-[var(--muted)]">
                  <th className="w-[18%] px-3 py-3 align-top font-medium">
                    <button type="button" onClick={() => changeUserSort("name")}>
                      Пользователь
                    </button>
                  </th>
                  <th className="w-[18%] px-3 py-3 align-top font-medium">Email</th>
                  <th className="w-[8%] px-3 py-3 align-top font-medium">
                    <button type="button" onClick={() => changeUserSort("online")}>
                      На сайте
                    </button>
                  </th>
                  <th className="w-[9%] px-3 py-3 align-top font-medium">
                    <button type="button" onClick={() => changeUserSort("created")}>
                      Регистрация
                    </button>
                  </th>
                  <th className="w-[15%] px-3 py-3 align-top font-medium">
                    <button type="button" onClick={() => changeUserSort("lastLogin")}>
                      Последний вход
                    </button>
                  </th>
                  <th className="w-[7%] px-3 py-3 align-top text-center font-medium">
                    <button type="button" onClick={() => changeUserSort("listings")}>
                      Объявления
                    </button>
                  </th>
                  <th className="w-[9%] px-3 py-3 align-top text-center font-medium">
                    <button type="button" onClick={() => changeUserSort("reports")}>
                      Жалобы
                    </button>
                  </th>
                  <th className="w-[16%] px-3 py-3 align-top font-medium">Действие</th>
                </tr>
              </thead>
              <tbody>
                {users.map((account) => (
                  <tr key={account.id} className="border-b border-[var(--line)] last:border-0">
                    <td className="px-3 py-3 align-top">
                      <Link
                        href={`/admin/users/${account.id}`}
                        prefetch={true}
                        className="font-semibold hover:underline"
                      >
                        {account.name}
                      </Link>
                      <p className="mt-1 text-xs text-[var(--muted)]">
                        На счете: {formatServicePrice(account.balanceMinor)} USD
                      </p>
                    </td>
                    <td className="px-3 py-3 align-top">
                      <Link
                        href={`/admin/users/${account.id}`}
                        prefetch={true}
                        className="break-all text-xs hover:underline"
                      >
                        {account.email}
                      </Link>
                      <p className={`mt-1 text-xs ${account.emailVerifiedAt ? "text-[var(--ok)]" : "text-[var(--danger)]"}`}>
                        {account.emailVerifiedAt ? "Подтверждён" : "Не подтверждён"}
                      </p>
                    </td>
                    <td className="px-3 py-3 align-top whitespace-nowrap">
                      <span className="inline-flex items-center gap-2">
                        <span
                          className={`h-2 w-2 rounded-full ${
                            account.isOnline
                              ? "bg-emerald-500"
                              : "bg-[var(--muted)]"
                          }`}
                          aria-hidden="true"
                        />
                        {account.isOnline ? "Онлайн" : "Не в сети"}
                      </span>
                    </td>
                    <td className="px-3 py-3 align-top whitespace-nowrap">{formatDate(account.createdAt)}</td>
                    <td className="px-3 py-3 align-top">
                      <p className="whitespace-nowrap">
                        {account.lastLoginAt
                          ? formatDateTime(account.lastLoginAt)
                          : "Ещё не входил"}
                      </p>
                      <p className="break-words text-xs text-[var(--muted)]">
                        IP: {account.lastLoginIp ?? "неизвестен"}
                      </p>
                      <p className="text-xs text-[var(--muted)]">
                        {account.lastLoginCountry
                          ? formatCountryCode(account.lastLoginCountry)
                          : "страна неизвестна"}
                      </p>
                    </td>
                    <td className="px-3 py-3 align-top text-center">{account._count.listings}</td>
                    <td className="px-3 py-3 align-top text-center whitespace-nowrap">
                      <p>Подал: {account._count.reportsFiled}</p>
                      <p className="text-xs text-[var(--muted)]">
                        На него: {account._count.reportsReceived}
                      </p>
                    </td>
                    <td className="px-3 py-3 align-top">
                      <div className="flex flex-nowrap items-center gap-1">
                        <button
                          type="button"
                          className={`btn btn-sm whitespace-nowrap px-2 py-1 text-xs ${
                            account.isBlocked ? "btn-secondary" : "btn-danger"
                          }`}
                          onClick={() => void setUserBlocked(account)}
                          disabled={
                            updatingUserId === account.id ||
                            deletingUserId === account.id
                          }
                        >
                          {updatingUserId === account.id
                            ? "Сохраняем…"
                            : account.isBlocked
                              ? "Разблок"
                              : "Блок"}
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-danger whitespace-nowrap px-2 py-1 text-xs"
                          onClick={() => void deleteUser(account)}
                          disabled={
                            updatingUserId === account.id ||
                            deletingUserId === account.id
                          }
                        >
                          {deletingUserId === account.id
                            ? "Удаляем…"
                            : "Удалить"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {!users.length && (
                  <tr>
                    <td colSpan={8} className="p-5 text-center text-[var(--muted)]">
                      Пользователи не найдены
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setUsersPage((page) => Math.max(0, page - 1))}
              disabled={usersPage === 0}
            >
              Назад
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setUsersPage((page) => page + 1)}
              disabled={(usersPage + 1) * USERS_PAGE_SIZE >= usersTotal}
            >
              Далее
            </button>
          </div>
        </section>
      )}

      {tab === "blog" && <BlogAdmin categories={categories} />}
      {tab === "announcement" && <SiteAnnouncementAdmin />}
      {tab === "paid-services" && <PaidServiceSettingsAdmin />}
      {tab === "telegram" && <TelegramPublishingAdmin />}
      {tab === "reports" && <UserReportsAdmin />}
    </div>
  );
}

function AdminListingCard({
  listing,
  showStatus,
  onApprove,
  onReject,
  onDelete,
  isUpdatingPlacement,
  onTogglePaidPlacement,
  onBumped,
  showTelegramAction,
  rejectLabel = "Отклонить",
}: {
  listing: Listing;
  showStatus?: boolean;
  onApprove?: () => void;
  onReject?: () => void;
  onDelete: () => void;
  isUpdatingPlacement?: boolean;
  onTogglePaidPlacement?: (durationDays?: number | null) => void;
  onBumped?: () => void;
  showTelegramAction?: boolean;
  rejectLabel?: string;
}) {
  const [placementDays, setPlacementDays] = useState("");
  // Размещение со сроком тоже занимает блок, хотя isPaidPlacement = false.
  const inPlacementBlock = isPaidPlacementActive(listing);
  return (
    <article className="card-surface space-y-3 p-4">
      <div className="flex flex-wrap items-start gap-2">
        <div className="flex flex-wrap gap-2">
          <TypeBadge type={listing.type} />
          <span className="chip">{listing.category.name}</span>
          {listing.isPaidPlacement && (
            <span className="chip badge-approved">
              В рекламном блоке: безвозмездно от администратора
            </span>
          )}
          <PlacementTimerChip
            paidPlacementUntil={listing.paidPlacementUntil ?? null}
            paidPlacementPausedAt={listing.paidPlacementPausedAt ?? null}
          />
        </div>
        {showStatus && (
          <div className="ml-auto">
            <StatusBadge status={listing.status} isPaused={listing.isPaused} />
          </div>
        )}
      </div>
      <h3 className="text-lg font-semibold">{listing.title}</h3>
      <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-[var(--muted)]">{listing.description}</p>
      {listing.status === "rejected" && (
        <p className="rounded-xl bg-[var(--danger-soft)] px-3 py-2 text-sm text-[var(--danger)]">
          Причина отклонения: {listing.rejectionReason || "не указана"}
        </p>
      )}
      <div className="flex flex-wrap gap-1.5">
        {listing.locations.map((loc) => (
          <span key={loc} className="chip">
            {loc}
          </span>
        ))}
      </div>
      <p className="text-xs text-[var(--muted)]">
        <Link href={`/admin/users/${listing.user.id}`} className="text-[var(--brand)] underline">
          {listing.user.name}
        </Link>{" "}
        · {formatDate(listing.createdAt)} · Просмотров:{" "}
        {listing.viewCount}
      </p>
      <p className="text-xs text-[var(--muted)]">
        TG: {listing.contactTelegram || "—"} · Tel: {listing.contactPhone || "—"} ·
        E-mail: {listing.contactEmail || "—"} · MAX: {listing.contactMax || "—"}
      </p>
      <div className="flex flex-wrap gap-2">
        {onApprove && (
          <button type="button" className="btn btn-primary" onClick={onApprove}>
            Одобрить
          </button>
        )}
        {onReject && listing.status !== "rejected" && (
          <button type="button" className="btn btn-secondary" onClick={onReject}>
            {rejectLabel}
          </button>
        )}
        {onTogglePaidPlacement && (
          <div className="flex flex-wrap items-center gap-2">
            {!inPlacementBlock && (
              <label className="flex items-center gap-1.5 text-xs text-[var(--muted)]">
                Срок, дней
                <input
                  type="number"
                  min={1}
                  max={365}
                  inputMode="numeric"
                  className="min-h-9 w-20 rounded-lg border border-[var(--line)] px-2 text-sm"
                  value={placementDays}
                  onChange={(e) => setPlacementDays(e.target.value)}
                  placeholder="бессрочно"
                  aria-label="Срок размещения в рекламном блоке, дней"
                />
              </label>
            )}
            <button
              type="button"
              className={`btn ${inPlacementBlock ? "btn-secondary" : "btn-primary"}`}
              onClick={() => onTogglePaidPlacement(placementDays ? Number(placementDays) : null)}
              disabled={isUpdatingPlacement}
            >
              {isUpdatingPlacement
                ? "Сохраняем…"
                : inPlacementBlock
                  ? "Снять из рекламного блока"
                  : "В рекламный блок"}
            </button>
          </div>
        )}
        {listing.status === "approved" &&
          !listing.isPaused &&
          onBumped && (
            <ListingBumpControl
              listingId={listing.id}
              bumpedAt={listing.bumpedAt}
              isAdmin
              onBumped={onBumped}
            />
          )}
        {showTelegramAction && listing.status === "approved" && !listing.isPaused && (
          <TelegramListingControl listingId={listing.id} />
        )}
        <button type="button" className="btn btn-danger" onClick={onDelete}>
          Удалить
        </button>
      </div>
    </article>
  );
}

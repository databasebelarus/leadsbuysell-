"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { StatusBadge, TypeBadge } from "@/components/StatusBadge";
import { formatDate } from "@/lib/format";
import type { Category, Listing, SessionUser } from "@/lib/types";

type Reaction = {
  id: number;
  sentiment: "positive" | "negative";
  comment: string;
  status: "pending" | "approved" | "rejected";
  rejectionReason: string | null;
  createdAt: string;
  author: { id: number; name: string; email: string };
  targetUser: { id: number; name: string; email: string };
  listing: { id: number; title: string; type: "buy" | "sell" } | null;
};

type Tab = "listings-pending" | "listings-all" | "reactions" | "categories";

export default function AdminPage() {
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [tab, setTab] = useState<Tab>("listings-pending");
  const [pending, setPending] = useState<Listing[]>([]);
  const [allListings, setAllListings] = useState<Listing[]>([]);
  const [reactions, setReactions] = useState<Reaction[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [categoryName, setCategoryName] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [updatingPlacementId, setUpdatingPlacementId] = useState<number | null>(null);

  const reload = useCallback(async () => {
    const me = await fetch("/api/auth/me").then((r) => r.json());
    if (!me.user || me.user.role !== "admin") {
      router.replace("/login");
      return;
    }
    setUser(me.user);

    const [p, a, r, c] = await Promise.all([
      fetch("/api/admin/listings?status=pending&limit=50").then((res) => res.json()),
      fetch("/api/admin/listings?limit=50").then((res) => res.json()),
      fetch("/api/admin/reactions?status=pending").then((res) => res.json()),
      fetch("/api/categories").then((res) => res.json()),
    ]);
    setPending(p.items ?? []);
    setAllListings(a.items ?? []);
    setReactions(r.reactions ?? []);
    setCategories(c.categories ?? []);
    setLoading(false);
  }, [router]);

  useEffect(() => {
    void Promise.resolve().then(reload);
  }, [reload]);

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
    if (!confirm("Удалить объявление?")) return;
    await fetch(`/api/admin/listings/${id}`, { method: "DELETE" });
    await reload();
  }

  async function setPaidPlacement(id: number, isPaidPlacement: boolean) {
    setError("");
    setUpdatingPlacementId(id);
    try {
      const res = await fetch(`/api/admin/listings/${id}/paid-placement`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isPaidPlacement }),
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

  async function moderateReaction(id: number, status: "approved" | "rejected") {
    let rejectionReason: string | null = null;
    if (status === "rejected") {
      rejectionReason = prompt("Причина отклонения")?.trim() || null;
      if (!rejectionReason) return;
    }
    const res = await fetch(`/api/admin/reactions/${id}`, {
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

  async function deleteReaction(id: number) {
    if (!confirm("Удалить реакцию?")) return;
    await fetch(`/api/admin/reactions/${id}`, { method: "DELETE" });
    await reload();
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
          {user?.name} · модерация объявлений, реакций и категорий
        </p>
      </section>

      <div className="flex flex-wrap gap-2">
        {(
          [
            ["listings-pending", "Очередь объявлений"],
            ["listings-all", "Все объявления"],
            ["reactions", "Модерация реакций"],
            ["categories", "Категории"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={`btn ${tab === key ? "btn-primary" : "btn-secondary"}`}
            onClick={() => setTab(key)}
          >
            {label}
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
        <div className="space-y-3">
          {allListings.map((listing) => (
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
                  ? () => void unpublish(listing.id)
                  : () => void moderateListing(listing.id, "rejected")
              }
              rejectLabel={listing.status === "approved" ? "Снять с публикации" : "Отклонить"}
              isPaidPlacement={listing.isPaidPlacement}
              isUpdatingPlacement={updatingPlacementId === listing.id}
              onTogglePaidPlacement={
                listing.status === "approved"
                  ? () => void setPaidPlacement(listing.id, !listing.isPaidPlacement)
                  : undefined
              }
              onDelete={() => void deleteListing(listing.id)}
            />
          ))}
        </div>
      )}

      {tab === "reactions" && (
        <div className="space-y-3">
          {reactions.map((reaction) => (
            <article key={reaction.id} className="card-surface space-y-2 p-4">
              <div className="flex flex-wrap gap-2">
                <span className="chip">
                  {reaction.sentiment === "positive"
                    ? "Положительная"
                    : "Отрицательная"}
                </span>
                <StatusBadge status={reaction.status} />
              </div>
              <p className="text-sm">
                <strong>{reaction.author.name}</strong> →{" "}
                <strong>{reaction.targetUser.name}</strong>
              </p>
              {reaction.listing && (
                <p className="text-sm text-[var(--muted)]">
                  Объявление: #{reaction.listing.id} {reaction.listing.title}
                </p>
              )}
              <p className="text-sm leading-relaxed">{reaction.comment}</p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => void moderateReaction(reaction.id, "approved")}
                >
                  Одобрить
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => void moderateReaction(reaction.id, "rejected")}
                >
                  Отклонить
                </button>
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={() => void deleteReaction(reaction.id)}
                >
                  Удалить
                </button>
              </div>
            </article>
          ))}
          {!reactions.length && (
            <p className="card-surface p-4 text-[var(--muted)]">
              Нет реакций на модерации
            </p>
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
    </div>
  );
}

function AdminListingCard({
  listing,
  showStatus,
  onApprove,
  onReject,
  onDelete,
  isPaidPlacement,
  isUpdatingPlacement,
  onTogglePaidPlacement,
  rejectLabel = "Отклонить",
}: {
  listing: Listing;
  showStatus?: boolean;
  onApprove?: () => void;
  onReject?: () => void;
  onDelete: () => void;
  isPaidPlacement?: boolean;
  isUpdatingPlacement?: boolean;
  onTogglePaidPlacement?: () => void;
  rejectLabel?: string;
}) {
  return (
    <article className="card-surface space-y-3 p-4">
      <div className="flex flex-wrap gap-2">
        <TypeBadge type={listing.type} />
        <span className="chip">{listing.category.name}</span>
        {showStatus && <StatusBadge status={listing.status} />}
        {isPaidPlacement && (
          <span className="chip text-[var(--brand)]">В рекламном блоке</span>
        )}
      </div>
      <h3 className="text-lg font-semibold">{listing.title}</h3>
      <p className="text-sm leading-relaxed text-[var(--muted)]">{listing.description}</p>
      <div className="flex flex-wrap gap-1.5">
        {listing.locations.map((loc) => (
          <span key={loc} className="chip">
            {loc}
          </span>
        ))}
      </div>
      <p className="text-xs text-[var(--muted)]">
        {listing.user.name} · {formatDate(listing.createdAt)}
      </p>
      <p className="text-xs text-[var(--muted)]">
        TG: {listing.contactTelegram || "—"} · Tel: {listing.contactPhone || "—"} ·
        Viber: {listing.contactViber || "—"} · WA: {listing.contactWhatsapp || "—"}
      </p>
      <div className="flex flex-wrap gap-2">
        {onApprove && (
          <button type="button" className="btn btn-primary" onClick={onApprove}>
            Одобрить
          </button>
        )}
        {onReject && (
          <button type="button" className="btn btn-secondary" onClick={onReject}>
            {rejectLabel}
          </button>
        )}
        {onTogglePaidPlacement && (
          <button
            type="button"
            className={`btn ${isPaidPlacement ? "btn-secondary" : "btn-primary"}`}
            onClick={onTogglePaidPlacement}
            disabled={isUpdatingPlacement}
          >
            {isUpdatingPlacement
              ? "Сохраняем…"
              : isPaidPlacement
                ? "Снять из рекламного блока"
                : "Разместить в рекламном блоке"}
          </button>
        )}
        <button type="button" className="btn btn-danger" onClick={onDelete}>
          Удалить
        </button>
      </div>
    </article>
  );
}

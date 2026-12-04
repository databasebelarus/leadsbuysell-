"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { AdminListingControls } from "@/components/AdminListingControls";
import { ListingCard } from "@/components/ListingCard";
import { ListingBumpControl } from "@/components/ListingBumpControl";
import { ListingPauseControl } from "@/components/ListingPauseControl";
import { ListingForm } from "@/components/ListingForm";
import { StatusBadge, TypeBadge } from "@/components/StatusBadge";
import { formatDate } from "@/lib/format";
import type { Category, Listing, SessionUser } from "@/lib/types";

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [listings, setListings] = useState<Listing[]>([]);
  const [editing, setEditing] = useState<Listing | null>(null);
  const [similar, setSimilar] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [listingNotice, setListingNotice] = useState("");

  const reload = useCallback(async () => {
    const me = await fetch("/api/auth/me").then((r) => r.json());
    if (!me.user) {
      router.replace("/login");
      return;
    }
    setUser(me.user);

    const [cats, mine] = await Promise.all([
      fetch("/api/categories").then((r) => r.json()),
      fetch("/api/listings?mine=1&limit=50").then((r) => r.json()),
    ]);

    setCategories(cats.categories ?? []);
    setListings(mine.items ?? []);

    const firstSell = (mine.items as Listing[] | undefined)?.find(
      (l) => l.type === "sell",
    );
    if (firstSell) {
      const sim = await fetch(`/api/listings/${firstSell.id}/similar`).then((r) =>
        r.json(),
      );
      setSimilar(sim.items ?? []);
    } else {
      setSimilar([]);
    }
    setLoading(false);
  }, [router]);

  useEffect(() => {
    void Promise.resolve().then(reload);
  }, [reload]);

  async function removeListing(id: number) {
    if (!confirm("Удалить объявление?")) return;
    await fetch(`/api/listings/${id}`, { method: "DELETE" });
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
    <div className="container space-y-6">
      <section>
        <h1 className="font-[family-name:var(--font-fraunces)] text-3xl sm:text-4xl">
          Кабинет объявлений
        </h1>
        <p className="mt-1 text-[var(--muted)]">
          Здравствуйте, {user?.name}. Создавайте объявления и управляйте своими
          публикациями.
        </p>
      </section>

      <ListingForm
        key={editing?.id ?? "new"}
        categories={categories}
        initial={editing}
        onSaved={async () => {
          setListingNotice(
            editing
              ? "Изменения отправлены на повторную модерацию. После проверки объявление снова появится в каталоге."
              : "Объявление отправлено на модерацию. После проверки оно появится в каталоге объявлений.",
          );
          setEditing(null);
          await reload();
        }}
      />
      {listingNotice && (
        <p
          role="status"
          aria-live="polite"
          className="rounded-xl bg-[var(--ok-soft)] px-3 py-2 text-sm text-[var(--ok)]"
        >
          {listingNotice}
        </p>
      )}

      <section id="my-listings" className="space-y-3">
        <h2 className="font-[family-name:var(--font-fraunces)] text-2xl">
          Мои объявления
        </h2>
        <div className="space-y-3">
          {listings.map((listing) => (
            <article key={listing.id} className="card-surface space-y-3 p-4">
              <div className="flex flex-wrap gap-2">
                <TypeBadge type={listing.type} />
                <span className="chip">{listing.category.name}</span>
                <StatusBadge status={listing.status} isPaused={listing.isPaused} />
              </div>
              <h3 className="text-lg font-semibold">
                <Link href={`/listings/${listing.id}`} className="hover:underline">
                  {listing.title}
                </Link>
              </h3>
              <p className="line-clamp-2 text-sm text-[var(--muted)]">
                {listing.description}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {listing.locations.map((loc) => (
                  <span key={loc} className="chip">
                    {loc}
                  </span>
                ))}
              </div>
              {listing.status === "rejected" && listing.rejectionReason && (
                <p className="rounded-xl bg-[var(--danger-soft)] px-3 py-2 text-sm text-[var(--danger)]">
                  Причина отклонения: {listing.rejectionReason}
                </p>
              )}
              <p className="text-xs text-[var(--muted)]">
                {formatDate(listing.createdAt)} · Просмотров: {listing.viewCount}
              </p>
              <div className="flex flex-wrap gap-2">
                {listing.status === "approved" && !listing.isPaused && (
                  <ListingBumpControl
                    listingId={listing.id}
                    bumpedAt={listing.bumpedAt}
                    isAdmin={user?.role === "admin"}
                    onBumped={() => void reload()}
                  />
                )}
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setEditing(listing)}
                >
                  Редактировать
                </button>
                {user?.role !== "admin" && (
                  <button
                    type="button"
                    className="btn btn-danger"
                    onClick={() => void removeListing(listing.id)}
                  >
                    Удалить
                  </button>
                )}
              </div>
              {listing.status === "approved" && (
                <ListingPauseControl
                  listingId={listing.id}
                  isPaused={listing.isPaused}
                  onChanged={() => void reload()}
                />
              )}
              {user?.role === "admin" && (
                <AdminListingControls
                  listingId={listing.id}
                  status={listing.status}
                  isPaused={listing.isPaused}
                  onChanged={() => void reload()}
                />
              )}
            </article>
          ))}
          {!listings.length && (
            <p className="text-[var(--muted)]">Пока нет объявлений.</p>
          )}
        </div>
      </section>

      {similar.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-[family-name:var(--font-fraunces)] text-2xl">
            Актуальные заявки «Куплю» по теме
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {similar.map((item) => (
              <ListingCard
                key={item.id}
                listing={item}
                isAdmin={user?.role === "admin"}
              />
            ))}
          </div>
        </section>
      )}

    </div>
  );
}

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ContactButtons } from "@/components/ContactButtons";
import { ListingCard } from "@/components/ListingCard";
import { ListingForm } from "@/components/ListingForm";
import { StatusBadge, TypeBadge } from "@/components/StatusBadge";
import { formatDate } from "@/lib/format";
import type { Category, Listing, SessionUser } from "@/lib/types";

type ReactionSent = {
  id: number;
  sentiment: "positive" | "negative";
  comment: string;
  status: "pending" | "approved" | "rejected";
  rejectionReason: string | null;
  createdAt: string;
  targetUser: { id: number; name: string; email: string };
  listing: { id: number; title: string; type: "buy" | "sell" } | null;
};

type ReactionReceived = {
  id: number;
  sentiment: "positive" | "negative";
  comment: string;
  createdAt: string;
  author: { id: number; name: string };
  listing: { id: number; title: string; type: "buy" | "sell" } | null;
};

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [listings, setListings] = useState<Listing[]>([]);
  const [editing, setEditing] = useState<Listing | null>(null);
  const [sent, setSent] = useState<ReactionSent[]>([]);
  const [received, setReceived] = useState<ReactionReceived[]>([]);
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

    const [cats, mine, sentRes, receivedRes] = await Promise.all([
      fetch("/api/categories").then((r) => r.json()),
      fetch("/api/listings?mine=1&limit=50").then((r) => r.json()),
      fetch("/api/reactions?scope=sent").then((r) => r.json()),
      fetch("/api/reactions?scope=received").then((r) => r.json()),
    ]);

    setCategories(cats.categories ?? []);
    setListings(mine.items ?? []);
    setSent(sentRes.reactions ?? []);
    setReceived(receivedRes.reactions ?? []);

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
                <StatusBadge status={listing.status} />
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
                {formatDate(listing.createdAt)}
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setEditing(listing)}
                >
                  Редактировать
                </button>
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={() => void removeListing(listing.id)}
                >
                  Удалить
                </button>
              </div>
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
              <div key={item.id} className="space-y-2">
                <ListingCard listing={item} />
                <div className="card-surface p-3">
                  <ContactButtons
                    telegram={item.contactTelegram}
                    phone={item.contactPhone}
                    viber={item.contactViber}
                    whatsapp={item.contactWhatsapp}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="card-surface space-y-3 p-4">
          <h2 className="font-[family-name:var(--font-fraunces)] text-xl">
            Отправленные реакции
          </h2>
          {sent.map((r) => (
            <div key={r.id} className="rounded-xl border border-[var(--line)] p-3">
              <div className="mb-1 flex flex-wrap gap-2">
                <span className="chip">
                  {r.sentiment === "positive" ? "Положительная" : "Отрицательная"}
                </span>
                <StatusBadge status={r.status} />
              </div>
              <p className="text-sm font-semibold">Кому: {r.targetUser.name}</p>
              <p className="text-sm text-[var(--muted)]">{r.comment}</p>
              {r.status === "rejected" && r.rejectionReason && (
                <p className="mt-2 text-sm text-[var(--danger)]">
                  Причина: {r.rejectionReason}
                </p>
              )}
            </div>
          ))}
          {!sent.length && <p className="text-sm text-[var(--muted)]">Пока пусто</p>}
        </div>

        <div className="card-surface space-y-3 p-4">
          <h2 className="font-[family-name:var(--font-fraunces)] text-xl">
            Полученные одобренные реакции
          </h2>
          {received.map((r) => (
            <div key={r.id} className="rounded-xl border border-[var(--line)] p-3">
              <p className="text-sm font-semibold">
                {r.sentiment === "positive" ? "Положительная" : "Отрицательная"} ·{" "}
                {r.author.name}
              </p>
              <p className="text-sm text-[var(--muted)]">{r.comment}</p>
            </div>
          ))}
          {!received.length && (
            <p className="text-sm text-[var(--muted)]">Пока пусто</p>
          )}
        </div>
      </section>
    </div>
  );
}

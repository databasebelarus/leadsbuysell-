"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { AdminListingControls } from "@/components/AdminListingControls";
import { ListingCard } from "@/components/ListingCard";
import { ListingBumpControl } from "@/components/ListingBumpControl";
import { ListingPauseControl } from "@/components/ListingPauseControl";
import { PaidServiceControl, type PaidServiceOffer } from "@/components/PaidServiceControl";
import { WalletControl } from "@/components/WalletControl";
import { ListingForm } from "@/components/ListingForm";
import { StatusBadge, TypeBadge } from "@/components/StatusBadge";
import { fetchSessionUser } from "@/lib/client-session";
import { formatDate } from "@/lib/format";
import type { Category, Listing, SessionUser } from "@/lib/types";

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [listings, setListings] = useState<Listing[]>([]);
  const [deletedListings, setDeletedListings] = useState<Listing[]>([]);
  const [selectedListingStatus, setSelectedListingStatus] =
    useState<Listing["status"] | "deleted">("pending");
  const [isListingFormOpen, setIsListingFormOpen] = useState(false);
  const [editing, setEditing] = useState<Listing | null>(null);
  const listingFormRef = useRef<HTMLDivElement>(null);
  const walletRef = useRef<HTMLDivElement>(null);
  const [similar, setSimilar] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [listingNotice, setListingNotice] = useState("");
  const [paidOffer, setPaidOffer] = useState<PaidServiceOffer | null>(null);
  const [paidOfferError, setPaidOfferError] = useState("");
  const [now, setNow] = useState<number | null>(null);
  const [isWalletOpen, setIsWalletOpen] = useState(false);

  function openWallet() {
    setIsWalletOpen(true);
    // Секция рендерится после переключения состояния — скроллим в следующем кадре.
    requestAnimationFrame(() => {
      walletRef.current?.scrollIntoView({ block: "start" });
    });
  }

  const reload = useCallback(async () => {
    setNow(Date.now());
    const me = await fetchSessionUser();
    if (!me) {
      router.replace("/login");
      return;
    }
    setUser(me);

    const [cats, mine, removed] = await Promise.all([
      fetch("/api/categories").then((r) => r.json()),
      fetch("/api/listings?mine=1&limit=50").then((r) => r.json()),
      fetch("/api/listings?mine=1&deleted=1&limit=50").then((r) => r.json()),
    ]);

    setCategories(cats.categories ?? []);
    setListings(mine.items ?? []);
    setDeletedListings(removed.items ?? []);
    try {
      const response = await fetch("/api/paid-services", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Не удалось загрузить платные услуги");
      setPaidOffer(data);
      setPaidOfferError("");
    } catch (error) {
      setPaidOffer(null);
      setPaidOfferError(error instanceof Error ? error.message : "Не удалось загрузить платные услуги");
    }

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

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const currentTime = Date.now();
    const expiries = listings
      .filter((listing) => !listing.isPaidPlacement && listing.paidPlacementUntil && !listing.paidPlacementPausedAt)
      .map((listing) => new Date(listing.paidPlacementUntil!).getTime())
      .filter((time) => Number.isFinite(time) && time > currentTime);
    if (!expiries.length) return;
    const delay = Math.min(2_147_483_647, Math.min(...expiries) - currentTime + 1000);
    const timer = setTimeout(() => void reload(), delay);
    return () => clearTimeout(timer);
  }, [listings, reload]);

  useEffect(() => {
    if (editing && isListingFormOpen) {
      listingFormRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }
  }, [editing, isListingFormOpen]);

  const listingGroups: {
    status: Listing["status"] | "deleted";
    title: string;
    emptyMessage: string;
    listings: Listing[];
  }[] = [
    {
      status: "pending",
      title: "На модерации",
      emptyMessage: "Нет объявлений на модерации.",
      listings: listings.filter((listing) => listing.status === "pending"),
    },
    {
      status: "approved",
      title: "Одобренные",
      emptyMessage: "Нет одобренных объявлений.",
      listings: listings.filter((listing) => listing.status === "approved"),
    },
    {
      status: "rejected",
      title: "Отклоненные",
      emptyMessage: "Нет отклоненных объявлений.",
      listings: listings.filter((listing) => listing.status === "rejected"),
    },
    {
      status: "deleted",
      title: "Удалённые",
      emptyMessage: "Нет удалённых объявлений.",
      listings: deletedListings,
    },
  ];
  const activeListingGroup = listingGroups.find(
    (group) => group.status === selectedListingStatus,
  );

  async function removeListing(id: number) {
    if (!confirm("Удалить объявление? Оно переместится в раздел «Удалённые» и будет храниться 30 дней без возможности восстановления. Оставшийся оплаченный срок размещения будет потерян.")) return;
    try {
      const response = await fetch(`/api/listings/${id}`, { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Не удалось удалить объявление");
      await reload();
    } catch (error) {
      setListingNotice(error instanceof Error ? error.message : "Не удалось удалить объявление");
    }
  }

  function renderListing(listing: Listing) {
    const isDeleted = Boolean(listing.deletedAt);
    if (isDeleted) {
      return (
        <article key={listing.id} className="card-surface space-y-3 p-4 opacity-80">
          <div className="flex flex-wrap items-start gap-2">
            <div className="flex flex-wrap gap-2">
              <TypeBadge type={listing.type} />
              <span className="chip">{listing.category.name}</span>
              <span className="chip badge-rejected">Удалено</span>
            </div>
          </div>
          <h3 className="text-lg font-semibold text-[var(--muted)]">
            {listing.title}
          </h3>
          <p className="line-clamp-2 whitespace-pre-wrap break-words text-sm text-[var(--muted)]">
            {listing.description}
          </p>
          <p className="text-xs text-[var(--muted)]">
            Удалено: {listing.deletedAt ? formatDate(listing.deletedAt) : "—"} ·
            хранится 30 дней, восстановление невозможно
          </p>
        </article>
      );
    }
    const placementActive = Boolean(listing.isPaidPlacement || (
      listing.paidPlacementUntil &&
      new Date(listing.paidPlacementUntil).getTime() >
        (listing.paidPlacementPausedAt ? new Date(listing.paidPlacementPausedAt).getTime() : (now ?? 0))
    ));
    return (
      <article key={listing.id} className="card-surface space-y-3 p-4">
        <div className="flex flex-wrap items-start gap-2">
          <div className="flex flex-wrap gap-2">
            <TypeBadge type={listing.type} />
            <span className="chip">{listing.category.name}</span>
          </div>
          <div className="ml-auto">
            <StatusBadge status={listing.status} isPaused={listing.isPaused} />
          </div>
        </div>
        <h3 className="text-lg font-semibold">
          <Link href={`/listings/${listing.id}`} className="hover:underline">
            {listing.title}
          </Link>
        </h3>
        <p className="line-clamp-2 whitespace-pre-wrap break-words text-sm text-[var(--muted)]">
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
              paidBumpPriceMinor={
                paidOffer?.currency === "USD" &&
                paidOffer.bumpPriceMinor !== null &&
                !paidOffer.orders.some(
                  (order) => order.listingId === listing.id && order.service === "bump",
                )
                  ? paidOffer.bumpPriceMinor
                  : null
              }
              onBumped={() => void reload()}
            />
          )}
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              setEditing(listing);
              if (isListingFormOpen) {
                listingFormRef.current?.scrollIntoView({
                  behavior: "smooth",
                  block: "start",
                });
              } else {
                setIsListingFormOpen(true);
              }
            }}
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
            placementActive={placementActive}
            placement={{
              isPaidPlacement: listing.isPaidPlacement,
              paidPlacementUntil: listing.paidPlacementUntil ?? null,
              paidPlacementPausedAt: listing.paidPlacementPausedAt ?? null,
            }}
            onChanged={() => void reload()}
          />
        )}
        {paidOffer && (
          <PaidServiceControl
            listingId={listing.id}
            active={listing.status === "approved" && !listing.isPaused}
            placementActive={placementActive}
            placementUntil={listing.paidPlacementUntil ?? null}
            placementPausedAt={listing.paidPlacementPausedAt ?? null}
            isAdminPlacement={listing.isPaidPlacement}
            now={now}
            offer={paidOffer}
            onChanged={() => void reload()}
            onOpenWallet={openWallet}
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
    );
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
        <button
          type="button"
          className="btn btn-primary mt-4"
          aria-expanded={isListingFormOpen}
          aria-controls="listing-form"
          onClick={() => {
            if (isListingFormOpen) {
              setIsListingFormOpen(false);
              setEditing(null);
            } else {
              setListingNotice("");
              setEditing(null);
              setIsListingFormOpen(true);
            }
          }}
        >
          {isListingFormOpen ? "Скрыть форму" : "Подать объявление"}
        </button>
        <button
          type="button"
          className="btn btn-secondary mt-4 ml-2"
          aria-expanded={isWalletOpen}
          aria-controls="wallet"
          onClick={() => setIsWalletOpen((open) => !open)}
        >
          {isWalletOpen ? "Скрыть кошелёк" : "Кошелёк"}
        </button>
      </section>

      {isWalletOpen && (
        <div ref={walletRef} className="scroll-mt-24">
          <WalletControl refresh={null} />
        </div>
      )}

      {isListingFormOpen && (
        <div ref={listingFormRef} id="listing-form" className="scroll-mt-24">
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
              setIsListingFormOpen(false);
              setSelectedListingStatus("pending");
              await reload();
            }}
          />
        </div>
      )}

      {listingNotice && (
        <p
          role="status"
          aria-live="polite"
          className="rounded-xl bg-[var(--ok-soft)] px-3 py-2 text-sm text-[var(--ok)]"
        >
          {listingNotice}
        </p>
      )}
      {paidOfferError && <p role="alert" className="text-sm text-[var(--danger)]">{paidOfferError}</p>}

      <section id="my-listings" className="space-y-3">
        <h2 className="font-[family-name:var(--font-fraunces)] text-2xl">
          Мои объявления
        </h2>
        <div
          className="flex flex-wrap gap-2"
          role="group"
          aria-label="Фильтр объявлений по статусу"
        >
          {listingGroups.map((group) => (
            <button
              key={group.status}
              type="button"
              className={`btn ${
                selectedListingStatus === group.status
                  ? "btn-primary"
                  : "btn-secondary"
              }`}
              aria-pressed={selectedListingStatus === group.status}
              aria-controls="my-listings-content"
              onClick={() => setSelectedListingStatus(group.status)}
            >
              {group.title} <span>({group.listings.length})</span>
            </button>
          ))}
        </div>
        <div id="my-listings-content" className="space-y-3">
          {activeListingGroup?.listings.length ? (
            activeListingGroup.listings.map(renderListing)
          ) : (
            <p className="text-sm text-[var(--muted)]">
              {activeListingGroup?.emptyMessage}
            </p>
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

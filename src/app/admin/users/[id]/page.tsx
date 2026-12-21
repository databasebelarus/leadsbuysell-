import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AdminListingControls } from "@/components/AdminListingControls";
import { AdminListingPaidPlacementControl } from "@/components/AdminListingPaidPlacementControl";
import { PlacementTimerChip } from "@/components/PlacementTimerChip";
import { ListingBumpControl } from "@/components/ListingBumpControl";
import { StatusBadge, TypeBadge } from "@/components/StatusBadge";
import { getSession } from "@/lib/auth";
import { asLocationList, formatDate } from "@/lib/format";
import { isPaidPlacementActive } from "@/lib/paid-placement";
import { formatServicePrice } from "@/lib/paid-service-pricing";
import { prisma } from "@/lib/prisma";

export default async function AdminUserPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="container">
          <div className="skeleton h-40 w-full" />
        </div>
      }
    >
      <AdminUserDetails params={params} />
    </Suspense>
  );
}

async function AdminUserDetails({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const admin = await getSession();
  if (!admin || admin.role !== "admin") redirect("/login");

  const { id } = await params;
  const userId = Number(id);
  if (!Number.isSafeInteger(userId) || userId < 1) notFound();

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      isBlocked: true,
      createdAt: true,
      emailVerifiedAt: true,
      listings: {
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: {
          id: true,
          title: true,
          description: true,
          type: true,
          status: true,
          isPaused: true,
          isPaidPlacement: true,
          paidPlacementUntil: true,
          paidPlacementPausedAt: true,
          bumpedAt: true,
          viewCount: true,
          locations: true,
          createdAt: true,
          contactTelegram: true,
          contactPhone: true,
          contactEmail: true,
          contactMax: true,
          category: { select: { name: true } },
        },
      },
      wallet: { select: { balanceMinor: true } },
      _count: {
        select: {
          reportsFiled: true,
          reportsReceived: true,
        },
      },
    },
  });
  if (!user) notFound();

  return (
    <div className="container space-y-5">
      <Link href="/admin" className="btn btn-secondary">
        Назад в админ-панель
      </Link>

      <section className="card-surface space-y-2 p-5">
        <h1 className="font-[family-name:var(--font-fraunces)] text-3xl sm:text-4xl">
          {user.name}
        </h1>
        <p>{user.email}</p>
        <p className="text-sm text-[var(--muted)]">
          Регистрация: {formatDate(user.createdAt)} · Email:{" "}
          {user.emailVerifiedAt ? "подтверждён" : "не подтверждён"} · Статус:{" "}
          {user.isBlocked ? "заблокирован" : "активен"}
        </p>
        <p className="text-sm text-[var(--muted)]">
          Объявлений: {user.listings.length}
        </p>
        <p className="text-sm font-semibold">
          На счете: {formatServicePrice(user.wallet?.balanceMinor ?? 0)} USD
        </p>
        <p className="text-sm text-[var(--muted)]">
          Жалоб подал: {user._count.reportsFiled} · Жалоб на него: {user._count.reportsReceived}
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Объявления пользователя</h2>
        {user.listings.map((listing) => (
          <article key={listing.id} className="card-surface space-y-3 p-4">
            <div className="flex flex-wrap gap-2">
              <TypeBadge type={listing.type} />
              <StatusBadge
                status={listing.status}
                isPaused={listing.isPaused}
              />
              <span className="chip">{listing.category.name}</span>
              {listing.isPaidPlacement && (
                <span className="chip badge-approved">
                  В рекламном блоке: безвозмездно от администратора
                </span>
              )}
              <PlacementTimerChip
                paidPlacementUntil={listing.paidPlacementUntil?.toISOString() ?? null}
                paidPlacementPausedAt={listing.paidPlacementPausedAt?.toISOString() ?? null}
              />
            </div>
            <h3 className="text-lg font-semibold">{listing.title}</h3>
            <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-[var(--muted)]">
              {listing.description}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {asLocationList(listing.locations).map((location) => (
                <span key={location} className="chip">
                  {location}
                </span>
              ))}
            </div>
            <p className="text-xs text-[var(--muted)]">
              {formatDate(listing.createdAt)} · Просмотров: {listing.viewCount}
            </p>
            <p className="text-xs text-[var(--muted)]">
              TG: {listing.contactTelegram || "—"} · Tel:{" "}
              {listing.contactPhone || "—"} · E-mail:{" "}
              {listing.contactEmail || "—"} · MAX:{" "}
              {listing.contactMax || "—"}
            </p>
            <div className="flex flex-wrap items-start gap-2 border-t border-[var(--line)] pt-3">
              <AdminListingControls
                listingId={listing.id}
                status={listing.status}
                isPaused={listing.isPaused}
                compact
                deleteLabel="Удалить"
              />
              {listing.status === "approved" && (
                <AdminListingPaidPlacementControl
                  listingId={listing.id}
                  isPaidPlacement={isPaidPlacementActive({
                    isPaidPlacement: listing.isPaidPlacement,
                    paidPlacementUntil: listing.paidPlacementUntil?.toISOString() ?? null,
                    paidPlacementPausedAt: listing.paidPlacementPausedAt?.toISOString() ?? null,
                  })}
                />
              )}
              {listing.status === "approved" && !listing.isPaused && (
                <ListingBumpControl
                  listingId={listing.id}
                  bumpedAt={listing.bumpedAt?.toISOString() ?? null}
                  isAdmin
                />
              )}
            </div>
          </article>
        ))}
        {!user.listings.length && (
          <p className="card-surface p-4 text-[var(--muted)]">
            У пользователя пока нет объявлений
          </p>
        )}
      </section>
    </div>
  );
}

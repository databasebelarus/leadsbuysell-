import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { AdminListingControls } from "@/components/AdminListingControls";
import { ContactButtons } from "@/components/ContactButtons";
import { ListingCard } from "@/components/ListingCard";
import { ListingDisclaimer } from "@/components/ListingDisclaimer";
import { ListingViewTracker } from "@/components/ListingViewTracker";
import { SellerVote } from "@/components/SellerVote";
import { StatusBadge, TypeBadge } from "@/components/StatusBadge";
import { getSession } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { listingPublicInclude, serializeListing } from "@/lib/listings";
import { pickSimilarBuys } from "@/lib/matching";
import { prisma } from "@/lib/prisma";
import type { Listing } from "@/lib/types";

type ListingDetailPageProps = {
  params: Promise<{ id: string }>;
};

export const instant = false;

export async function generateMetadata({
  params,
}: ListingDetailPageProps): Promise<Metadata> {
  await connection();
  const { id } = await params;
  const listingId = Number(id);
  if (!Number.isSafeInteger(listingId) || listingId <= 0 || listingId > 2147483647) {
    return {
      title: "Объявление не найдено",
      robots: { index: false, follow: false },
    };
  }

  const listing = await prisma.listing.findUnique({
    where: { id: listingId },
    select: {
      id: true,
      title: true,
      description: true,
      status: true,
      isPaused: true,
    },
  });
  if (!listing || listing.status !== "approved" || listing.isPaused) {
    return {
      title: "Объявление недоступно",
      robots: { index: false, follow: false },
    };
  }

  const description =
    listing.description.replace(/\s+/g, " ").trim().slice(0, 160) ||
    `Объявление «${listing.title}» на LeadsBuySell.`;
  const url = `/listings/${listing.id}`;

  return {
    title: listing.title,
    description,
    alternates: { canonical: url },
    openGraph: {
      type: "article",
      title: listing.title,
      description,
      url,
    },
    twitter: {
      card: "summary",
      title: listing.title,
      description,
    },
  };
}

export default async function ListingDetailPage({
  params,
}: ListingDetailPageProps) {
  await connection();
  const { id } = await params;
  const listingId = Number(id);
  if (!Number.isSafeInteger(listingId) || listingId <= 0 || listingId > 2147483647) notFound();

  const listing = await prisma.listing.findUnique({
    where: { id: listingId },
    include: listingPublicInclude,
  });
  if (!listing) notFound();

  const session = await getSession();
  const isAdmin = session?.role === "admin";
  const canView =
    (listing.status === "approved" && !listing.isPaused) ||
    session?.id === listing.userId ||
    isAdmin;
  if (!canView) notFound();

  const canVote =
    session !== null &&
    session.id !== listing.userId &&
    listing.status === "approved" &&
    !listing.isPaused;
  const ownVote = canVote
    ? await prisma.sellerVote.findUnique({
        where: {
          voterId_sellerId: { voterId: session.id, sellerId: listing.userId },
        },
        select: { positive: true },
      })
    : null;

  const serialized = serializeListing(listing);

  let similar: Listing[] = [];
  if (
    listing.type === "sell" &&
    ((listing.status === "approved" && !listing.isPaused) ||
      session?.id === listing.userId ||
      isAdmin)
  ) {
    const buys = await prisma.listing.findMany({
      where: { type: "buy", status: "approved", isPaused: false },
      include: listingPublicInclude,
      take: 80,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    const same = buys.filter((b) => b.categoryId === listing.categoryId);
    const other = buys.filter((b) => b.categoryId !== listing.categoryId);
    const picked = [
      ...pickSimilarBuys(listing, same, 5),
      ...pickSimilarBuys(listing, other, 5),
    ].slice(0, 5);
    similar = picked.map(
      (item) => serializeListing(item, Boolean(session)) as unknown as Listing,
    );
  }

  return (
    <div className="container space-y-6">
      <ListingViewTracker listingId={listing.id} />
      <nav aria-label="Хлебные крошки" className="flex flex-wrap gap-2 text-sm">
        <Link href="/" className="font-semibold text-[var(--brand)]">
          Каталог
        </Link>
        <span aria-hidden="true">/</span>
        <Link
          href={`/categories/${listing.category.slug}`}
          className="font-semibold text-[var(--brand)]"
        >
          {listing.category.name}
        </Link>
      </nav>

      <article className="card-surface space-y-5 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            <TypeBadge type={listing.type} />
            <span className="chip">{listing.category.name}</span>
            {(listing.status !== "approved" || listing.isPaused) && (
              <StatusBadge status={listing.status} isPaused={listing.isPaused} />
            )}
          </div>
          <p className="ml-auto max-w-full break-words text-right text-sm text-[var(--muted)]">
            {formatDate(listing.createdAt)}
            {isAdmin && <> · Просмотров: {listing.viewCount}</>}
          </p>
        </div>

        <h1 className="font-[family-name:var(--font-fraunces)] text-3xl leading-tight sm:text-4xl">
          {listing.title}
        </h1>

        <section>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-[var(--muted)]">
            Текст объявления
          </h2>
          <p className="whitespace-pre-wrap break-words leading-relaxed">{listing.description}</p>
        </section>

        <section>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-[var(--muted)]">
            Геопозиция лидов
          </h2>
          <div className="flex flex-wrap gap-2">
            {serialized.locations.map((loc) => (
              <span key={loc} className="chip">
                {loc}
              </span>
            ))}
          </div>
        </section>

        <section>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-[var(--muted)]">
            Контакты
          </h2>
          <div className="flex flex-wrap items-start gap-3">
            <div className="min-w-0 flex-[1_1_18rem]">
              {session ? (
                <ContactButtons
                  telegram={listing.contactTelegram}
                  phone={listing.contactPhone}
                  email={listing.contactEmail}
                  max={listing.contactMax}
                />
              ) : (
                <p className="text-sm text-[var(--muted)]">
                  Контакты доступны после входа.{" "}
                  <Link href="/login" className="font-semibold text-[var(--brand)]">
                    Войти
                  </Link>{" "}
                  или{" "}
                  <Link href="/register" className="font-semibold text-[var(--brand)]">
                    зарегистрироваться
                  </Link>
                  .
                </p>
              )}
            </div>
            <div className="ml-auto max-w-full space-y-2 text-right">
              {canVote && (
                <SellerVote
                  key={listing.id}
                  listingId={listing.id}
                  initialVote={ownVote?.positive ?? null}
                />
              )}
              <p className="break-words text-sm text-[var(--muted)]">
                Автор:{" "}
                {listing.status === "approved" && !listing.isPaused ? (
                  <Link href={`/users/${listing.user.id}`} className="listing-author-link font-semibold">
                    {listing.user.name}
                  </Link>
                ) : listing.user.name}
              </p>
            </div>
          </div>
        </section>

        {isAdmin && (
          <AdminListingControls
            listingId={listing.id}
            status={listing.status}
            isPaused={listing.isPaused}
          />
        )}
        <ListingDisclaimer />
      </article>

      {similar.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-[family-name:var(--font-fraunces)] text-2xl">
            Похожие запросы «Куплю»
          </h2>
          <p className="text-sm text-[var(--muted)]">
            Подборка по категории, геопозиции и ключевым словам — чтобы продавец мог
            сразу связаться со спросом.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            {similar.map((item) => (
              <ListingCard
                key={item.id}
                listing={item}
                isAdmin={isAdmin}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

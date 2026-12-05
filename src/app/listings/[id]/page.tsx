import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Analytics } from "@/components/Analytics";
import { AdminListingControls } from "@/components/AdminListingControls";
import { ContactButtons } from "@/components/ContactButtons";
import { ListingCard } from "@/components/ListingCard";
import { ListingDisclaimer } from "@/components/ListingDisclaimer";
import { ListingViewTracker } from "@/components/ListingViewTracker";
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

export async function generateMetadata({
  params,
}: ListingDetailPageProps): Promise<Metadata> {
  const { id } = await params;
  const listingId = Number(id);
  if (!Number.isSafeInteger(listingId) || listingId <= 0) {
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

export default function ListingDetailPage({
  params,
}: ListingDetailPageProps) {
  return (
    <Suspense
      fallback={
        <div className="container">
          <div className="skeleton h-64 w-full" />
        </div>
      }
    >
      <ListingDetailContent params={params} />
    </Suspense>
  );
}

async function ListingDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const listingId = Number(id);
  if (!Number.isFinite(listingId)) notFound();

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
      {listing.status === "approved" && !listing.isPaused && (
        <Analytics
          pagePath={`/listings/${listing.id}`}
          pageTitle={listing.title}
        />
      )}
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
        <div className="flex flex-wrap gap-2">
          <TypeBadge type={listing.type} />
          <span className="chip">{listing.category.name}</span>
          {(listing.status !== "approved" || listing.isPaused) && (
            <StatusBadge status={listing.status} isPaused={listing.isPaused} />
          )}
        </div>

        <div>
          <h1 className="font-[family-name:var(--font-fraunces)] text-3xl leading-tight sm:text-4xl">
            {listing.title}
          </h1>
          <p className="mt-2 text-sm text-[var(--muted)]">
            {listing.user.name} · {formatDate(listing.createdAt)}
            {isAdmin && <> · Просмотров: {listing.viewCount}</>}
          </p>
        </div>

        <section>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-[var(--muted)]">
            Текст объявления
          </h2>
          <p className="whitespace-pre-wrap leading-relaxed">{listing.description}</p>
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
          {session ? (
            <ContactButtons
              telegram={listing.contactTelegram}
              phone={listing.contactPhone}
              viber={listing.contactViber}
              whatsapp={listing.contactWhatsapp}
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

import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { ListingFeed } from "@/components/ListingFeed";
import { ListingCard } from "@/components/ListingCard";
import { getSession } from "@/lib/auth";
import { listingActivityOrder, listingPublicInclude, queryListings, serializeListing } from "@/lib/listings";
import { prisma } from "@/lib/prisma";

const homeDescription =
  "Покупайте и продавайте лиды: выбирайте предложения по категориям и географии или публикуйте объявление. Связывайтесь с авторами напрямую.";
const homeSocialTitle = "Купить и продать лиды — LeadsBuySell";

export const metadata: Metadata = {
  title: { absolute: homeSocialTitle },
  description: homeDescription,
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    title: homeSocialTitle,
    description: homeDescription,
    url: "/",
  },
  twitter: {
    card: "summary",
    title: homeSocialTitle,
    description: homeDescription,
  },
};

export const instant = false;

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string | string[] }>;
}) {
  await connection();
  const query = await searchParams;
  const type = query.type === "buy" || query.type === "sell" ? query.type : "";
  const activeListingWhere = {
    status: "approved" as const,
    isPaused: false,
    deletedAt: null,
  };
  const [categories, paidPlacementResult, initialResult, session, announcement] =
    await Promise.all([
      prisma.category.findMany({
        orderBy: { name: "asc" },
        include: {
          _count: {
            select: { listings: { where: activeListingWhere } },
          },
        },
      }),
      prisma.listing.findMany({
        where: {
          ...activeListingWhere,
          OR: [
            { isPaidPlacement: true },
            { paidPlacementUntil: { gt: new Date() }, paidPlacementPausedAt: null },
          ],
        },
        include: listingPublicInclude,
        orderBy: listingActivityOrder,
      }),
      queryListings({
        status: "approved",
        isPaused: false,
        type: type || undefined,
        limit: 12,
      }),
      getSession(),
      prisma.siteAnnouncement.findUnique({
        where: { id: 1 },
        select: { content: true },
      }),
    ]);
  const isAdmin = session?.role === "admin";
  const categoriesWithListings = categories.filter(
    (category) => category._count.listings > 0,
  );
  const paidListings = paidPlacementResult.map((rawListing) => {
    const listing = serializeListing(rawListing);
    return {
    ...listing,
    createdAt: listing.createdAt.toISOString(),
    updatedAt: listing.updatedAt.toISOString(),
    bumpedAt: listing.bumpedAt?.toISOString() ?? null,
    };
  });
  const initialListings = initialResult.items.map((listing) => ({
    ...listing,
    createdAt: listing.createdAt.toISOString(),
    updatedAt: listing.updatedAt.toISOString(),
    bumpedAt: listing.bumpedAt?.toISOString() ?? null,
  }));

  return (
    <div className="container space-y-6">
      <section className="rise-in space-y-3 pt-2">
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,24rem)] lg:items-center">
          <div className="space-y-3">
            <p className="text-sm font-semibold text-[var(--brand-name)]">
              LeadsBuySell
            </p>
            <h1 className="max-w-3xl font-[family-name:var(--font-fraunces)] text-4xl leading-tight sm:text-5xl">
              Куплю и продам лиды — в одном каталоге
            </h1>
            <p className="max-w-2xl text-base leading-relaxed text-[var(--muted)] sm:text-lg">
              LeadsBuySell — площадка для покупки и продажи лидов. Публикуйте
              объявления, находите предложения по категориям и географии и
              связывайтесь с авторами напрямую.
            </p>
          </div>
          {announcement?.content.trim() && (
            <aside
              aria-labelledby="home-announcement-title"
              className="rounded-2xl border border-[var(--line-strong)] bg-[var(--hover-bg)] p-5 text-sm leading-relaxed"
            >
              <h2
                id="home-announcement-title"
                className="chip badge-announcement mb-2 uppercase"
              >
                УВЕДОМЛЕНИЕ ПОЛЬЗОВАТЕЛЯМ
              </h2>
              <p className="whitespace-pre-wrap">{announcement.content}</p>
            </aside>
          )}
        </div>
      </section>

      <section
        aria-labelledby="paid-ads-heading"
        className="card-surface paid-placement-section rise-in space-y-4 p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="text-sm font-semibold uppercase tracking-[0.12em] text-[var(--brand)]">
              Платное размещение
            </p>
            <h2
              id="paid-ads-heading"
              className="font-[family-name:var(--font-fraunces)] text-2xl"
            >
              Рекламные объявления
            </h2>
          </div>
        </div>

        {paidListings.length > 0 ? (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {paidListings.map((listing) => (
              <ListingCard
                key={listing.id}
                listing={listing}
                isAdmin={isAdmin}
                compact
                showPaidPlacementBadge={false}
              />
            ))}
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-[var(--line-strong)] bg-[var(--hover-bg)] px-4 py-6 text-center">
            <p className="font-semibold">Пока нет рекламных объявлений</p>
            {isAdmin && (
              <p className="mt-1 text-sm text-[var(--muted)]">
                Разместите одобренное объявление в рекламном блоке через админ-панель.
              </p>
            )}
          </div>
        )}
      </section>

      <ListingFeed
        key={type}
        categories={categories}
        isAdmin={isAdmin}
        initialType={type}
        initialListings={initialListings}
        initialHasMore={initialResult.hasMore}
      >
        {categoriesWithListings.length > 0 && (
          <section aria-labelledby="categories-heading" className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2
                id="categories-heading"
                className="font-[family-name:var(--font-fraunces)] text-2xl"
              >
                Категории с объявлениями
              </h2>
              <span className="text-sm text-[var(--muted)]">
                Выберите интересующий раздел
              </span>
            </div>
            <nav aria-label="Категории объявлений" className="flex flex-wrap gap-2">
              {categoriesWithListings.map((category) => (
                <Link
                  key={category.id}
                  href={`/categories/${category.slug}`}
                  className="chip home-category-chip transition hover:border-[var(--brand)] hover:text-[var(--brand)]"
                >
                  {category.name} · {category._count.listings}
                </Link>
              ))}
            </nav>
          </section>
        )}
      </ListingFeed>
    </div>
  );
}

import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ListingCard } from "@/components/ListingCard";
import { listingPublicInclude, serializeListing } from "@/lib/listings";
import { prisma } from "@/lib/prisma";
import { SITE_URL } from "@/lib/site";
import type { Listing } from "@/lib/types";

const PAGE_SIZE = 12;

const activeListingWhere = {
  status: "approved" as const,
  isPaused: false,
};

type CategoryPageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string | string[] }>;
};

function parsePage(value: string | string[] | undefined) {
  const page = Number(Array.isArray(value) ? value[0] : value ?? "1");
  return Number.isSafeInteger(page) && page > 0 ? page : 1;
}

async function findCategory(slug: string) {
  return prisma.category.findUnique({
    where: { slug },
    select: {
      id: true,
      name: true,
      slug: true,
      _count: {
        select: { listings: { where: activeListingWhere } },
      },
    },
  });
}

function pageCanonical(slug: string, page: number) {
  return page > 1
    ? `/categories/${slug}?page=${page}`
    : `/categories/${slug}`;
}

export async function generateMetadata({
  params,
  searchParams,
}: CategoryPageProps): Promise<Metadata> {
  await connection();
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const category = await findCategory(slug);
  if (!category) {
    return {
      title: "Категория не найдена",
      robots: { index: false, follow: false },
    };
  }

  const page = parsePage(query.page);
  const listingCount = category._count.listings;
  const totalPages = Math.ceil(listingCount / PAGE_SIZE);
  if (page > Math.max(totalPages, 1)) notFound();

  const title = `Лиды в категории «${category.name}»`;
  const description =
    `Актуальные объявления о покупке и продаже лидов в категории «${category.name}». ` +
    "Изучайте предложения и связывайтесь с авторами напрямую.";
  const canonical = pageCanonical(category.slug, page);

  return {
    title,
    description,
    alternates: { canonical },
    robots: { index: listingCount > 0, follow: true },
    openGraph: {
      type: "website",
      title,
      description,
      url: new URL(canonical, SITE_URL).toString(),
    },
    twitter: {
      card: "summary",
      title,
      description,
    },
  };
}

export default function CategoryPage({
  params,
  searchParams,
}: CategoryPageProps) {
  return (
    <Suspense
      fallback={
        <div className="container">
          <div className="skeleton h-64 w-full" />
        </div>
      }
    >
      <CategoryContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function CategoryContent({
  params,
  searchParams,
}: CategoryPageProps) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const page = parsePage(query.page);
  await connection();

  const category = await findCategory(slug);
  if (!category) notFound();

  const total = category._count.listings;
  const totalPages = Math.ceil(total / PAGE_SIZE);
  if (page > Math.max(totalPages, 1)) notFound();

  const [rawListings, otherCategories] = await Promise.all([
    prisma.listing.findMany({
      where: { ...activeListingWhere, categoryId: category.id },
      include: listingPublicInclude,
      orderBy: [{ bumpedAt: "desc" }, { createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.category.findMany({
      where: {
        id: { not: category.id },
        listings: { some: activeListingWhere },
      },
      select: { name: true, slug: true },
      orderBy: { name: "asc" },
    }),
  ]);

  const listings: Listing[] = rawListings.map((listing) => ({
    ...serializeListing(listing),
    bumpedAt: listing.bumpedAt?.toISOString() ?? null,
    createdAt: listing.createdAt.toISOString(),
    updatedAt: listing.updatedAt.toISOString(),
  }));

  return (
    <div className="container space-y-6">
      <nav aria-label="Хлебные крошки" className="flex gap-2 text-sm">
        <Link href="/catalog" className="font-semibold text-[var(--brand)]">
          Каталог
        </Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{category.name}</span>
      </nav>

      <header className="card-surface space-y-3 p-5 sm:p-6">
        <h1 className="font-[family-name:var(--font-fraunces)] text-3xl leading-tight sm:text-4xl">
          Лиды: {category.name}
        </h1>
        <p className="max-w-3xl leading-relaxed text-[var(--muted)]">
          В разделе собраны объявления о покупке и продаже лидов в категории
          «{category.name}». Изучайте актуальные предложения и связывайтесь с
          авторами напрямую.
        </p>
        <p className="text-sm text-[var(--muted)]">
          Активных объявлений: {total}
        </p>
      </header>

      {listings.length > 0 ? (
        <section aria-label={`Объявления: ${category.name}`} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            {listings.map((listing) => (
              <ListingCard key={listing.id} listing={listing} />
            ))}
          </div>

          {totalPages > 1 && (
            <nav
              aria-label="Страницы объявлений"
              className="flex flex-wrap items-center justify-center gap-3"
            >
              {page > 1 && (
                <Link
                  href={pageCanonical(category.slug, page - 1)}
                  rel="prev"
                  className="btn btn-secondary"
                >
                  Предыдущая
                </Link>
              )}
              <span className="text-sm text-[var(--muted)]">
                Страница {page} из {totalPages}
              </span>
              {page < totalPages && (
                <Link
                  href={pageCanonical(category.slug, page + 1)}
                  rel="next"
                  className="btn btn-secondary"
                >
                  Следующая
                </Link>
              )}
            </nav>
          )}
        </section>
      ) : (
        <p className="card-surface p-5 text-[var(--muted)]">
          В этой категории пока нет опубликованных объявлений.
        </p>
      )}

      {otherCategories.length > 0 && (
        <nav
          aria-labelledby="other-categories-heading"
          className="card-surface space-y-3 p-5"
        >
          <h2
            id="other-categories-heading"
            className="font-[family-name:var(--font-fraunces)] text-2xl"
          >
            Другие категории с объявлениями
          </h2>
          <div className="flex flex-wrap gap-2">
            {otherCategories.map((otherCategory) => (
              <Link
                key={otherCategory.slug}
                href={`/categories/${otherCategory.slug}`}
                className="chip transition hover:border-[var(--brand)] hover:text-[var(--brand)]"
              >
                {otherCategory.name}
              </Link>
            ))}
          </div>
        </nav>
      )}
    </div>
  );
}

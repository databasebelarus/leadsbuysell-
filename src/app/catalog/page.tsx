import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { CatalogCategoryList } from "@/components/CatalogCategoryList";
import { prisma } from "@/lib/prisma";

const catalogDescription =
  "Смотрите объявления о покупке и продаже лидов по категориям. Выбирайте подходящие предложения по тематике и переходите к подробностям.";
const catalogSocialTitle = "Каталог лидов — LeadsBuySell";

export const metadata: Metadata = {
  title: "Каталог лидов",
  description: catalogDescription,
  alternates: {
    canonical: "/catalog",
  },
  openGraph: {
    type: "website",
    title: catalogSocialTitle,
    description: catalogDescription,
    url: "/catalog",
  },
  twitter: {
    card: "summary",
    title: catalogSocialTitle,
    description: catalogDescription,
  },
};

const activeListingWhere = {
  status: "approved" as const,
  isPaused: false,
};

type CatalogPageProps = {
  searchParams: Promise<{ category?: string | string[] }>;
};

export default function CatalogPage({ searchParams }: CatalogPageProps) {
  return (
    <Suspense
      fallback={
        <div className="container">
          <div className="skeleton h-64 w-full" />
        </div>
      }
    >
      <CatalogContent searchParams={searchParams} />
    </Suspense>
  );
}

async function CatalogContent({ searchParams }: CatalogPageProps) {
  await connection();
  const query = await searchParams;
  const category = Array.isArray(query.category)
    ? query.category[0]
    : query.category;
  if (category) redirect(`/categories/${encodeURIComponent(category)}`);

  const categories = await prisma.category.findMany({
    orderBy: { name: "asc" },
    include: {
      _count: {
        select: { listings: { where: activeListingWhere } },
      },
    },
  });

  return (
    <div className="container space-y-6">
      <header className="space-y-3">
        <p className="text-sm font-semibold text-[var(--brand-name)]">
          LeadsBuySell
        </p>
        <h1 className="font-[family-name:var(--font-fraunces)] text-3xl leading-tight sm:text-4xl">
          Каталог объявлений
        </h1>
        <p className="max-w-3xl leading-relaxed text-[var(--muted)]">
          Все разделы каталога и количество опубликованных объявлений в каждом.
        </p>
      </header>
      <CatalogCategoryList
        categories={categories.map((category) => ({
          id: category.id,
          name: category.name,
          slug: category.slug,
          listingCount: category._count.listings,
        }))}
      />
    </div>
  );
}

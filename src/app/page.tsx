import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Analytics } from "@/components/Analytics";
import { ListingFeed } from "@/components/ListingFeed";
import { ListingCard } from "@/components/ListingCard";
import { getSession } from "@/lib/auth";
import { queryListings } from "@/lib/listings";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = {
  alternates: {
    canonical: "/",
  },
};

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="container">
          <div className="skeleton h-40 w-full" />
        </div>
      }
    >
      <HomeContent />
    </Suspense>
  );
}

async function HomeContent() {
  await connection();
  const [categories, paidPlacementResult, session] = await Promise.all([
    prisma.category.findMany({ orderBy: { name: "asc" } }),
    queryListings({
      status: "approved",
      isPaused: false,
      isPaidPlacement: true,
      limit: 6,
    }),
    getSession(),
  ]);
  const isAdmin = session?.role === "admin";
  const paidListings = paidPlacementResult.items.map((listing) => ({
    ...listing,
    createdAt: listing.createdAt.toISOString(),
    updatedAt: listing.updatedAt.toISOString(),
  }));

  return (
    <div className="container space-y-6">
      <Analytics
        pagePath="/"
        pageTitle="LeadsBuySell — покупка и продажа B2B-лидов"
      />
      <section className="rise-in space-y-3 pt-2">
        <p className="text-sm font-semibold uppercase tracking-[0.14em] text-[var(--brand)]">
          LeadsBuySell
        </p>
        <h1 className="max-w-3xl font-[family-name:var(--font-fraunces)] text-4xl leading-tight sm:text-5xl">
          Куплю и продам лиды — в одном каталоге
        </h1>
        <p className="max-w-2xl text-base leading-relaxed text-[var(--muted)] sm:text-lg">
          Одобренные объявления с фильтрами по типу, категории и геопозиции.
          Прокручивайте ленту — следующие карточки подгрузятся сами.
        </p>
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
            <p className="max-w-2xl text-sm leading-relaxed text-[var(--muted)]">
              Одобренные объявления, выбранные администратором для платного
              размещения. Оплата пока не подключена.
            </p>
          </div>
          <span className="chip">Реклама</span>
        </div>

        {paidListings.length > 0 ? (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {paidListings.map((listing) => (
              <ListingCard
                key={listing.id}
                listing={listing}
                isAdmin={isAdmin}
                compact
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

      <ListingFeed categories={categories} isAdmin={isAdmin} />
    </div>
  );
}

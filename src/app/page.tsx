import { Suspense } from "react";
import { connection } from "next/server";
import { ListingFeed } from "@/components/ListingFeed";
import { prisma } from "@/lib/prisma";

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
  const categories = await prisma.category.findMany({
    orderBy: { name: "asc" },
  });

  return (
    <div className="container space-y-6">
      <section className="rise-in space-y-3 pt-2">
        <p className="text-sm font-semibold uppercase tracking-[0.14em] text-[var(--brand)]">
          LeadBuySell
        </p>
        <h1 className="max-w-3xl font-[family-name:var(--font-fraunces)] text-4xl leading-tight sm:text-5xl">
          Куплю и продам лиды — в одном каталоге
        </h1>
        <p className="max-w-2xl text-base leading-relaxed text-[var(--muted)] sm:text-lg">
          Одобренные объявления с фильтрами по типу, категории и геопозиции.
          Прокручивайте ленту — следующие карточки подгрузятся сами.
        </p>
      </section>

      <ListingFeed categories={categories} />
    </div>
  );
}

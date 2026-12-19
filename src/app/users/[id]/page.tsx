import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ListingCard } from "@/components/ListingCard";
import { ReportUserControl } from "@/components/ReportUserControl";
import { getSession } from "@/lib/auth";
import { listingActivityOrder, listingPublicInclude, serializeListing } from "@/lib/listings";
import { CATEGORY_PAGE_SIZE, isPageOutOfRange, parsePage } from "@/lib/pagination";
import { prisma } from "@/lib/prisma";
import type { Listing } from "@/lib/types";

export const instant = false;

export const metadata: Metadata = {
  title: "Объявления пользователя",
  robots: { index: false, follow: true },
};

type UserPageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string | string[] }>;
};

export default async function UserPage({ params, searchParams }: UserPageProps) {
  await connection();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const userId = Number(id);
  if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(userId) || userId > 2147483647) {
    notFound();
  }

  const activeListingWhere = { status: "approved" as const, isPaused: false };
  const [user, session] = await Promise.all([
    prisma.user.findFirst({
      where: { id: userId, role: "user" },
      select: {
        name: true,
        _count: {
          select: {
            listings: { where: activeListingWhere },
            reportsFiled: true,
            reportsReceived: true,
          },
        },
      },
    }),
    getSession(),
  ]);
  if (!user) notFound();

  const page = parsePage(query.page);
  const total = user._count.listings;
  if (isPageOutOfRange(page, total, CATEGORY_PAGE_SIZE)) notFound();
  const totalPages = Math.ceil(total / CATEGORY_PAGE_SIZE);
  const rawListings = await prisma.listing.findMany({
    where: { ...activeListingWhere, userId },
    include: listingPublicInclude,
    orderBy: listingActivityOrder,
    skip: (page - 1) * CATEGORY_PAGE_SIZE,
    take: CATEGORY_PAGE_SIZE,
  });
  const listings: Listing[] = rawListings.map((listing) => ({
    ...serializeListing(listing),
    bumpedAt: listing.bumpedAt?.toISOString() ?? null,
    createdAt: listing.createdAt.toISOString(),
    updatedAt: listing.updatedAt.toISOString(),
  }));
  const pageUrl = (pageNumber: number) =>
    pageNumber > 1 ? `/users/${userId}?page=${pageNumber}` : `/users/${userId}`;

  return (
    <div className="container space-y-6">
      <header className="card-surface space-y-3 p-5 sm:p-6">
        <h1 className="font-[family-name:var(--font-fraunces)] text-3xl leading-tight sm:text-4xl">
          {user.name}
        </h1>
        <p className="text-sm text-[var(--muted)]">Активных объявлений: {total}</p>
        {session?.role === "admin" && (
          <div className="flex flex-wrap gap-3 text-sm">
            <span className="chip">Жалоб подал: {user._count.reportsFiled}</span>
            <span className="chip">На него жаловались: {user._count.reportsReceived}</span>
          </div>
        )}
        <ReportUserControl
          userId={userId}
          userName={user.name}
          canReport={Boolean(session && session.id !== userId)}
        />
      </header>
      <section aria-label="Объявления пользователя" className="space-y-4">
        <h2 className="text-xl font-semibold">Объявления пользователя</h2>
        {listings.length > 0 ? (
          <div className="grid gap-4 sm:grid-cols-2">
            {listings.map((listing) => (
              <ListingCard
                key={listing.id}
                listing={listing}
                isAdmin={session?.role === "admin"}
              />
            ))}
          </div>
        ) : (
          <p className="card-surface p-5 text-[var(--muted)]">Активных объявлений пока нет.</p>
        )}
        {totalPages > 1 && (
          <nav aria-label="Страницы объявлений" className="flex flex-wrap items-center justify-center gap-3">
            {page > 1 && (
              <Link href={pageUrl(page - 1)} rel="prev" className="btn btn-secondary">Предыдущая</Link>
            )}
            <span className="text-sm text-[var(--muted)]">Страница {page} из {totalPages}</span>
            {page < totalPages && (
              <Link href={pageUrl(page + 1)} rel="next" className="btn btn-secondary">Следующая</Link>
            )}
          </nav>
        )}
      </section>
    </div>
  );
}

import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ContactButtons } from "@/components/ContactButtons";
import { ListingCard } from "@/components/ListingCard";
import { TypeBadge } from "@/components/StatusBadge";
import { getSession } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import {
  getReactionStats,
  listingPublicInclude,
  serializeListing,
} from "@/lib/listings";
import { pickSimilarBuys } from "@/lib/matching";
import { prisma } from "@/lib/prisma";
import type { Listing } from "@/lib/types";

export default function ListingDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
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
    include: {
      ...listingPublicInclude,
      reactions: {
        where: { status: "approved" },
        orderBy: { createdAt: "desc" },
        include: { author: { select: { id: true, name: true } } },
      },
    },
  });
  if (!listing) notFound();

  const session = await getSession();
  const canView =
    listing.status === "approved" ||
    session?.id === listing.userId ||
    session?.role === "admin";
  if (!canView) notFound();

  const stats = await getReactionStats([listing.userId]);
  const serialized = serializeListing(listing, stats);

  let similar: Listing[] = [];
  if (
    listing.type === "sell" &&
    (listing.status === "approved" ||
      session?.id === listing.userId ||
      session?.role === "admin")
  ) {
    const buys = await prisma.listing.findMany({
      where: { type: "buy", status: "approved" },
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
    const simStats = await getReactionStats(picked.map((p) => p.userId));
    similar = picked.map((item) => serializeListing(item, simStats) as unknown as Listing);
  }

  return (
    <div className="container space-y-6">
      <Link href="/" className="text-sm font-semibold text-[var(--brand)]">
        ← К каталогу
      </Link>

      <article className="card-surface space-y-5 p-5">
        <div className="flex flex-wrap gap-2">
          <TypeBadge type={listing.type} />
          <span className="chip">{listing.category.name}</span>
          {listing.status !== "approved" && (
            <span className={`chip badge-${listing.status}`}>{listing.status}</span>
          )}
        </div>

        <div>
          <h1 className="font-[family-name:var(--font-fraunces)] text-3xl leading-tight sm:text-4xl">
            {listing.title}
          </h1>
          <p className="mt-2 text-sm text-[var(--muted)]">
            {listing.user.name} · +{stats.get(listing.userId)?.positive ?? 0} / −
            {stats.get(listing.userId)?.negative ?? 0} · {formatDate(listing.createdAt)}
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
            Геопозиция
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
          <ContactButtons
            telegram={listing.contactTelegram}
            phone={listing.contactPhone}
            viber={listing.contactViber}
            whatsapp={listing.contactWhatsapp}
          />
        </section>

        {listing.reactions.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-[var(--muted)]">
              Одобренные реакции об авторе
            </h2>
            {listing.reactions.map((reaction) => (
              <div
                key={reaction.id}
                className="rounded-xl border border-[var(--line)] bg-[#f8fbf9] p-3"
              >
                <p className="mb-1 text-sm font-semibold">
                  {reaction.sentiment === "positive" ? "Положительная" : "Отрицательная"}{" "}
                  · {reaction.author.name}
                </p>
                <p className="text-sm leading-relaxed text-[var(--muted)]">
                  {reaction.comment}
                </p>
              </div>
            ))}
          </section>
        )}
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
              <div key={item.id} className="space-y-3">
                <ListingCard listing={item} />
                <div className="card-surface p-3">
                  <ContactButtons
                    telegram={item.contactTelegram}
                    phone={item.contactPhone}
                    viber={item.contactViber}
                    whatsapp={item.contactWhatsapp}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

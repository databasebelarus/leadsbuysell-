import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { LISTING_BUMP_COOLDOWN_MS } from "@/lib/listing-bump-constants";

type BumpResult =
  | { ok: true; bumpedAt: Date }
  | {
      ok: false;
      status: 404 | 409 | 429;
      error: string;
      availableAt?: Date;
    };

export async function bumpListing(
  listingId: number,
  ownerId?: number,
): Promise<BumpResult> {
  const now = new Date();
  const cutoff = new Date(now.getTime() - LISTING_BUMP_COOLDOWN_MS);
  const ownerFilter: Prisma.ListingWhereInput =
    ownerId === undefined ? {} : { userId: ownerId };
  const where: Prisma.ListingWhereInput = {
    id: listingId,
    ...ownerFilter,
    status: "approved",
    isPaused: false,
    OR: [{ bumpedAt: null }, { bumpedAt: { lte: cutoff } }],
  };

  const updated = await prisma.listing.updateMany({
    where,
    data: { bumpedAt: now, sortAt: now, lastRefreshedAt: now },
  });
  if (updated.count === 1) return { ok: true, bumpedAt: now };

  const listing = await prisma.listing.findFirst({
    where: { id: listingId, ...ownerFilter },
    select: { status: true, isPaused: true, bumpedAt: true },
  });
  if (!listing) {
    return { ok: false, status: 404, error: "Объявление не найдено" };
  }
  if (listing.status !== "approved" || listing.isPaused) {
    return {
      ok: false,
      status: 409,
      error: "Поднимать можно только опубликованные объявления вне паузы",
    };
  }

  const availableAt = listing.bumpedAt
    ? new Date(listing.bumpedAt.getTime() + LISTING_BUMP_COOLDOWN_MS)
    : now;
  return {
    ok: false,
    status: 429,
    error: "Это объявление уже поднимали за последние 24 часа",
    availableAt,
  };
}

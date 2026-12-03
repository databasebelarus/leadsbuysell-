import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { locationsOverlap, parseLocations } from "./locations";

export const listingPublicInclude = {
  category: { select: { id: true, name: true, slug: true } },
  user: {
    select: {
      id: true,
      name: true,
    },
  },
} satisfies Prisma.ListingInclude;

export function serializeListing<T extends { locations: unknown }>(
  listing: T,
): Omit<T, "locations"> & { locations: string[] } {
  const locations = parseLocations(listing.locations);
  return { ...listing, locations };
}

type ListFilters = {
  type?: "buy" | "sell";
  categoryId?: number;
  locations?: string[];
  q?: string;
  status?: "pending" | "approved" | "rejected";
  isPaused?: boolean;
  isPaidPlacement?: boolean;
  userId?: number;
  limit?: number;
  offset?: number;
};

export async function queryListings(filters: ListFilters) {
  const limit = Math.min(Math.max(filters.limit ?? 12, 1), 50);
  const offset = Math.max(filters.offset ?? 0, 0);

  const where: Prisma.ListingWhereInput = {};
  if (filters.status) where.status = filters.status;
  if (filters.isPaused !== undefined) where.isPaused = filters.isPaused;
  if (filters.isPaidPlacement !== undefined) {
    where.isPaidPlacement = filters.isPaidPlacement;
  }
  if (filters.type) where.type = filters.type;
  if (filters.categoryId) where.categoryId = filters.categoryId;
  if (filters.userId) where.userId = filters.userId;
  if (filters.q) {
    where.OR = [
      { title: { contains: filters.q } },
      { description: { contains: filters.q } },
    ];
  }

  // When filtering by locations, over-fetch then filter in memory (JSON array overlap).
  // For MVP dataset sizes this is reliable and keeps MySQL JSON handling simple.
  const locationFilter = filters.locations?.filter(Boolean) ?? [];
  const fetchTake = locationFilter.length ? Math.min(offset + limit + 200, 500) : limit;
  const fetchSkip = locationFilter.length ? 0 : offset;

  const [rawItems, totalRaw] = await Promise.all([
    prisma.listing.findMany({
      where,
      include: listingPublicInclude,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: fetchSkip,
      take: fetchTake,
    }),
    prisma.listing.count({ where }),
  ]);

  let items = rawItems;
  let total = totalRaw;

  if (locationFilter.length) {
    const filtered = rawItems.filter((item) =>
      locationsOverlap(item.locations, locationFilter),
    );
    // Approximate total: if we didn't hit fetch cap, filtered length is exact for first page window.
    // For accurate totals under location filter, recount via broader scan when needed.
    const allForCount =
      totalRaw > fetchTake
        ? await prisma.listing.findMany({
            where,
            select: { id: true, locations: true },
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          })
        : filtered.map((f) => ({ id: f.id, locations: f.locations }));

    const matchedIds = new Set(
      (totalRaw > fetchTake
        ? allForCount.filter((item) => locationsOverlap(item.locations, locationFilter))
        : filtered
      ).map((item) => item.id),
    );

    total = matchedIds.size;
    items = filtered.slice(offset, offset + limit);
  }

  return {
    items: items.map((item) => serializeListing(item)),
    total,
    limit,
    offset,
    hasMore: offset + items.length < total,
  };
}

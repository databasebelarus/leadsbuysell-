import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { locationsOverlap, parseLocations } from "./locations";

export const listingPublicInclude = {
  category: { select: { id: true, name: true, slug: true } },
  user: {
    select: {
      id: true,
      name: true,
      _count: {
        select: {
          reactionsReceived: true,
        },
      },
    },
  },
} satisfies Prisma.ListingInclude;

export async function getReactionStats(userIds: number[]) {
  if (!userIds.length) return new Map<number, { positive: number; negative: number }>();

  const grouped = await prisma.reaction.groupBy({
    by: ["targetUserId", "sentiment"],
    where: {
      targetUserId: { in: userIds },
      status: "approved",
    },
    _count: { _all: true },
  });

  const map = new Map<number, { positive: number; negative: number }>();
  for (const id of userIds) {
    map.set(id, { positive: 0, negative: 0 });
  }
  for (const row of grouped) {
    const current = map.get(row.targetUserId) ?? { positive: 0, negative: 0 };
    if (row.sentiment === "positive") current.positive = row._count._all;
    else current.negative = row._count._all;
    map.set(row.targetUserId, current);
  }
  return map;
}

export function serializeListing<T extends { locations: unknown; user?: { id: number } }>(
  listing: T,
  stats?: Map<number, { positive: number; negative: number }>,
): Omit<T, "locations"> & {
  locations: string[];
  reactionStats?: { positive: number; negative: number };
} {
  const locations = parseLocations(listing.locations);
  const reactionStats =
    listing.user && stats
      ? stats.get(listing.user.id) ?? { positive: 0, negative: 0 }
      : undefined;

  return {
    ...listing,
    locations,
    reactionStats,
  };
}

type ListFilters = {
  type?: "buy" | "sell";
  categoryId?: number;
  locations?: string[];
  q?: string;
  status?: "pending" | "approved" | "rejected";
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

  const userIds = items.map((i) => i.user.id);
  const stats = await getReactionStats(userIds);

  return {
    items: items.map((item) => serializeListing(item, stats)),
    total,
    limit,
    offset,
    hasMore: offset + items.length < total,
  };
}

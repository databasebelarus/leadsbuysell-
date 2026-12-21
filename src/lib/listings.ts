import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "./prisma";
import { locationsOverlap, parseLocations } from "./locations";
import { notDeletedWhere } from "./deleted-listings";
import { activePlacementWhere } from "./paid-placement-slots";

export const listingPublicInclude = {
  category: { select: { id: true, name: true, slug: true } },
  user: {
    select: {
      id: true,
      name: true,
    },
  },
} satisfies Prisma.ListingInclude;

export const listingActivityOrder = [
  { sortAt: "desc" },
  { id: "desc" },
] satisfies Prisma.ListingOrderByWithRelationInput[];

export const listingCreatedOrder = [
  { createdAt: "desc" },
  { id: "desc" },
] satisfies Prisma.ListingOrderByWithRelationInput[];

type ListingWithContacts = {
  locations: unknown;
  contactTelegram: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
  contactMax: string | null;
  sortAt: Date;
  lastRefreshedAt: Date;
  contentUpdatedAt: Date | null;
  paidPlacementUntil?: Date | null;
  paidPlacementPausedAt?: Date | null;
  deletedAt?: Date | null;
};
type ListingContactKeys = Exclude<
  keyof ListingWithContacts,
  "locations" | "sortAt" | "lastRefreshedAt" | "contentUpdatedAt" |
  "paidPlacementUntil" | "paidPlacementPausedAt" | "deletedAt"
>;

export function serializeListing<T extends ListingWithContacts>(
  listing: T,
  includeContacts = false,
): Omit<T, keyof ListingWithContacts> &
  { locations: string[]; paidPlacementUntil: string | null; paidPlacementPausedAt: string | null } &
  Pick<ListingWithContacts, ListingContactKeys> {
  const {
    locations,
    contactTelegram,
    contactPhone,
    contactEmail,
    contactMax,
    sortAt,
    lastRefreshedAt,
    contentUpdatedAt,
    paidPlacementUntil,
    paidPlacementPausedAt,
    deletedAt,
    ...publicListing
  } = listing;
  void sortAt;
  void lastRefreshedAt;
  void contentUpdatedAt;

  return {
    ...publicListing,
    locations: parseLocations(locations),
    paidPlacementUntil: paidPlacementUntil?.toISOString() ?? null,
    paidPlacementPausedAt: paidPlacementPausedAt?.toISOString() ?? null,
    deletedAt: deletedAt?.toISOString() ?? null,
    contactTelegram: includeContacts ? contactTelegram : null,
    contactPhone: includeContacts ? contactPhone : null,
    contactEmail: includeContacts ? contactEmail : null,
    contactMax: includeContacts ? contactMax : null,
  };
}

type ListFilters = {
  type?: "buy" | "sell";
  categoryId?: number;
  locations?: string[];
  q?: string;
  status?: "pending" | "approved" | "rejected";
  isPaused?: boolean;
  isPaidPlacement?: boolean;
  /** Объявления, занимающие место в рекламном блоке. */
  inPlacementBlock?: boolean;
  userId?: number;
  limit?: number;
  offset?: number;
  includeContacts?: boolean;
  order?: "activity" | "created";
  includeDeleted?: boolean;
  onlyDeleted?: boolean;
};

export async function queryListings(filters: ListFilters) {
  const limit = Math.min(Math.max(filters.limit ?? 12, 1), 50);
  const offset = Math.max(filters.offset ?? 0, 0);

  const where: Prisma.ListingWhereInput = filters.onlyDeleted
    ? { deletedAt: { not: null } }
    : filters.includeDeleted
      ? {}
      : { ...notDeletedWhere };
  if (filters.status) where.status = filters.status;
  if (filters.isPaused !== undefined) where.isPaused = filters.isPaused;
  if (filters.isPaidPlacement !== undefined) {
    where.isPaidPlacement = filters.isPaidPlacement;
  }
  if (filters.inPlacementBlock) {
    // activePlacementWhere uses OR, so it must not overwrite the search OR.
    where.AND = [activePlacementWhere(new Date())];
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
  const orderBy: Prisma.ListingOrderByWithRelationInput[] =
    filters.order === "created"
      ? listingCreatedOrder
      : listingActivityOrder;

  const [rawItems, totalRaw] = await Promise.all([
    prisma.listing.findMany({
      where,
      include: listingPublicInclude,
      orderBy,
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
            orderBy,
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
    items: items.map((item) => serializeListing(item, filters.includeContacts)),
    total,
    limit,
    offset,
    hasMore: offset + items.length < total,
  };
}

import { prisma } from "@/lib/prisma";
import { expiredDeletedWhere, notDeletedWhere } from "@/lib/deleted-listings";
import { DEFAULT_LISTING_LIFETIME_DAYS, listingLifetimeCutoff } from "@/lib/listing-lifetime";

export async function cleanupExpiredListings(now = new Date()) {
  const settings = await prisma.paidServiceSettings.findUnique({
    where: { id: 1 },
    select: { listingLifetimeDays: true },
  });
  const days = settings?.listingLifetimeDays ?? DEFAULT_LISTING_LIFETIME_DAYS;
  const cutoff = listingLifetimeCutoff(now, days);
  const result = await prisma.listing.deleteMany({
    where: {
      ...notDeletedWhere,
      lastRefreshedAt: { lt: cutoff },
      paidServiceReservations: { none: {} },
    },
  });
  return result.count;
}

/** Безвозвратно удаляет объявления, пролежавшие в «Удалённых» больше 30 дней. */
export async function purgeExpiredDeletedListings(now = new Date()) {
  const result = await prisma.listing.deleteMany({
    where: {
      ...expiredDeletedWhere(now),
      paidServiceReservations: { none: {} },
    },
  });
  return result.count;
}

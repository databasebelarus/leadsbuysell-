import { prisma } from "@/lib/prisma";
import { expiredDeletedWhere, notDeletedWhere } from "@/lib/deleted-listings";

export const LISTING_INACTIVITY_RETENTION_MS = 31 * 24 * 60 * 60 * 1000;

export async function cleanupExpiredListings(now = new Date()) {
  const cutoff = new Date(now.getTime() - LISTING_INACTIVITY_RETENTION_MS);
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

import { prisma } from "@/lib/prisma";

export const LISTING_INACTIVITY_RETENTION_MS = 31 * 24 * 60 * 60 * 1000;

export async function cleanupExpiredListings(now = new Date()) {
  const cutoff = new Date(now.getTime() - LISTING_INACTIVITY_RETENTION_MS);
  const result = await prisma.listing.deleteMany({
    where: { lastRefreshedAt: { lt: cutoff }, paidServiceReservations: { none: {} } },
  });
  return result.count;
}

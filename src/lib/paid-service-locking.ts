import type { Prisma } from "@/generated/prisma/client";

export async function lockListing(transaction: Prisma.TransactionClient, listingId: number) {
  await transaction.$queryRaw`SELECT id FROM listings WHERE id = ${listingId} FOR UPDATE`;
}

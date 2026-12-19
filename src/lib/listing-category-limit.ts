import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

/**
 * Действующий лимит объявлений одного пользователя в одной категории.
 * null — лимит не задан администратором.
 */
export async function listingsPerCategoryLimit(
  client: Prisma.TransactionClient | typeof prisma = prisma,
): Promise<number | null> {
  const settings = await client.paidServiceSettings.findUnique({
    where: { id: 1 },
    select: { listingsPerCategoryLimit: true },
  });
  return settings?.listingsPerCategoryLimit ?? null;
}

/**
 * Сколько объявлений пользователь уже подал в категорию.
 * Учитываются все объявления, кроме удалённых: черновиков в системе нет,
 * а отклонённые и находящиеся на модерации тоже занимают место в лимите.
 */
export async function countUserListingsInCategory(
  userId: number,
  categoryId: number,
  client: Prisma.TransactionClient | typeof prisma = prisma,
): Promise<number> {
  return client.listing.count({
    where: { userId, categoryId, deletedAt: null },
  });
}

export type CategoryLimitCheck =
  | { allowed: true }
  | { allowed: false; limit: number; used: number };

/** Проверка лимита внутри транзакции создания или переноса объявления. */
export async function checkCategoryLimit(
  transaction: Prisma.TransactionClient,
  userId: number,
  categoryId: number,
  excludeListingId?: number,
): Promise<CategoryLimitCheck> {
  const limit = await listingsPerCategoryLimit(transaction);
  if (limit === null) return { allowed: true };

  const used = await transaction.listing.count({
    where: {
      userId,
      categoryId,
      deletedAt: null,
      ...(excludeListingId ? { id: { not: excludeListingId } } : {}),
    },
  });

  return used < limit ? { allowed: true } : { allowed: false, limit, used };
}

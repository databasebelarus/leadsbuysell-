import type { Prisma } from "@/generated/prisma/client";

/** Удалённые объявления хранятся 30 дней, затем удаляются безвозвратно. */
export const DELETED_LISTING_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

/** Объявления, доступные пользователю и посетителям: удалённые исключены. */
export const notDeletedWhere = { deletedAt: null } satisfies Prisma.ListingWhereInput;

/** Удалённые объявления, срок хранения которых истёк. */
export function expiredDeletedWhere(now = new Date()): Prisma.ListingWhereInput {
  return {
    deletedAt: {
      not: null,
      lt: new Date(now.getTime() - DELETED_LISTING_RETENTION_MS),
    },
  };
}

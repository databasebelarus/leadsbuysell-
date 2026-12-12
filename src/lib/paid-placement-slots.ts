import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

/**
 * Объявления, занимающие место в рекламном блоке: размещённые администратором
 * вручную либо с неистёкшим оплаченным сроком. Приостановленные тоже занимают
 * место — их срок заморожен и вернётся после возобновления.
 * Незавершённые счета также резервируют место.
 */
export function activePlacementWhere(now: Date): Prisma.ListingWhereInput {
  return {
    OR: [
      { isPaidPlacement: true },
      { paidPlacementUntil: { gt: now }, paidPlacementPausedAt: null },
      { paidPlacementUntil: { not: null }, paidPlacementPausedAt: { not: null } },
      { paidServiceReservations: { some: { service: "placement" } } },
    ],
  };
}

/** Блокировка настроек услуг: сериализует одновременные покупки размещения. */
export async function lockPlacementSlots(transaction: Prisma.TransactionClient) {
  await transaction.$queryRaw`SELECT id FROM paid_service_settings WHERE id = 1 FOR UPDATE`;
}

export async function countActivePlacements(
  now: Date,
  client: Prisma.TransactionClient | typeof prisma = prisma,
): Promise<number> {
  return client.listing.count({ where: activePlacementWhere(now) });
}

/** Сколько мест в рекламном блоке ещё свободно. null — лимит не задан. */
export async function placementSlotsLeft(
  now: Date,
  client: Prisma.TransactionClient | typeof prisma = prisma,
): Promise<number | null> {
  const settings = await client.paidServiceSettings.findUnique({ where: { id: 1 } });
  const slots = settings?.placementSlots ?? null;
  if (slots === null) return null;
  const used = await countActivePlacements(now, client);
  return Math.max(0, slots - used);
}

/** Проверка свободного места внутри транзакции покупки. */
export async function hasFreePlacementSlot(
  transaction: Prisma.TransactionClient,
  now: Date,
): Promise<boolean> {
  const left = await placementSlotsLeft(now, transaction);
  return left === null || left > 0;
}

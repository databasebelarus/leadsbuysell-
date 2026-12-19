import { randomUUID } from "node:crypto";
import type { PaidService, PaidServiceOrder, Prisma } from "@/generated/prisma/client";
import { createGmpayOrder, gmpayTestConfig, queryGmpayOrder, type GatewayOrder } from "@/lib/gmpay-test-gateway";
import { sameGmpayAmount } from "@/lib/gmpay-signature";
import { hasPlacementTime, newPlacementListingUpdate } from "@/lib/paid-placement";
import { hasFreePlacementSlot, lockPlacementSlots } from "@/lib/paid-placement-slots";
import { lockListing } from "@/lib/paid-service-locking";
import { prisma } from "@/lib/prisma";

export class PaidServiceError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
  }
}

export async function reservePaidService(
  userId: number,
  listingId: number,
  service: PaidService,
  expectedCurrency: string,
  expectedAmountMinor: number,
): Promise<PaidServiceOrder> {
  if (!gmpayTestConfig()) throw new PaidServiceError("Оплата пока недоступна", 503);
  return prisma.$transaction(async (transaction) => {
    await lockListing(transaction, listingId);
    const listing = await transaction.listing.findUnique({ where: { id: listingId } });
    if (!listing || listing.userId !== userId) throw new PaidServiceError("Объявление не найдено", 404);
    if (listing.status !== "approved" || listing.isPaused) {
      throw new PaidServiceError("Услуга доступна только для опубликованного объявления", 409);
    }
    const reservation = await transaction.paidServiceReservation.findUnique({
      where: { listingId_service: { listingId, service } },
      include: { order: true },
    });
    if (reservation) return reservation.order;
    const unresolved = await transaction.paidServiceOrder.findFirst({
      where: { userId, listingId, service, status: "review" },
      select: { id: true },
    });
    if (unresolved) throw new PaidServiceError("Предыдущий платёж требует проверки администратором", 409);
    if (service === "placement" && (listing.isPaidPlacement || hasPlacementTime(listing, new Date()))) {
      throw new PaidServiceError("Объявление уже размещено в рекламном блоке", 409);
    }
    if (service === "placement") {
      await lockPlacementSlots(transaction);
      if (!(await hasFreePlacementSlot(transaction, new Date()))) {
        throw new PaidServiceError("Свободных мест в рекламном блоке нет. Попробуйте позже", 409);
      }
    }
    const settings = await transaction.paidServiceSettings.findUnique({ where: { id: 1 } });
    const amountMinor = service === "placement" ? settings?.placementPriceMinor : settings?.bumpPriceMinor;
    if (!settings || amountMinor == null) throw new PaidServiceError("Продажа услуги отключена", 409);
    if (settings.currency !== expectedCurrency || amountMinor !== expectedAmountMinor) {
      throw new PaidServiceError("Цена изменилась. Обновите страницу и проверьте новую цену", 409);
    }
    const order = await transaction.paidServiceOrder.create({
      data: { id: randomUUID(), userId, listingId, service, currency: settings.currency, amountMinor, placementDurationDays: settings.placementDurationDays },
    });
    await transaction.paidServiceReservation.create({ data: { listingId, service, orderId: order.id } });
    return order;
  }, { isolationLevel: "ReadCommitted" });
}

function sameSnapshot(order: PaidServiceOrder, provider: GatewayOrder): boolean {
  // A selectable order stores a zero amount until the payer picks a network.
  const storedAmount = order.actualAmount && !sameGmpayAmount(order.actualAmount, "0", 6) ? order.actualAmount : null;
  return (!order.tradeId || order.tradeId === provider.trade_id) &&
    (!storedAmount || !provider.actual_amount || sameGmpayAmount(storedAmount, provider.actual_amount, 6)) &&
    (!order.receiveAddress || !provider.receive_address || order.receiveAddress === provider.receive_address) &&
    (!order.paymentUrl || order.paymentUrl === provider.payment_url);
}

async function releaseReservation(transaction: Prisma.TransactionClient, orderId: string) {
  await transaction.paidServiceReservation.deleteMany({ where: { orderId } });
}

async function applyProviderState(orderId: string, provider: GatewayOrder): Promise<PaidServiceOrder> {
  const identity = await prisma.paidServiceOrder.findUnique({ where: { id: orderId } });
  if (!identity) throw new PaidServiceError("Счёт не найден", 404);
  return prisma.$transaction(async (transaction) => {
    await lockListing(transaction, identity.listingId);
    await transaction.$queryRaw`SELECT id FROM paid_service_orders WHERE id = ${orderId} FOR UPDATE`;
    const order = await transaction.paidServiceOrder.findUniqueOrThrow({ where: { id: orderId } });
    if (!sameSnapshot(order, provider)) throw new Error("GMPay order snapshot changed");
    if (order.status === "paid" || order.status === "review") return order;

    const snapshot = {
      tradeId: provider.trade_id,
      actualAmount: provider.actual_amount || null,
      receiveAddress: provider.receive_address || null,
      paymentUrl: provider.payment_url,
      expiresAt: new Date(provider.expiration_time * 1000),
    };
    // Status 4 means the payer has not chosen a network yet.
    if (provider.status === 1 || provider.status === 4) {
      if (order.status === "closed") return order;
      return transaction.paidServiceOrder.update({
        where: { id: orderId }, data: { ...snapshot, status: "pending" },
      });
    }
    if (provider.status === 3) {
      await releaseReservation(transaction, orderId);
      return transaction.paidServiceOrder.update({
        where: { id: orderId }, data: { ...snapshot, status: "closed" },
      });
    }

    const now = new Date();
    const listing = await transaction.listing.findUnique({ where: { id: order.listingId } });
    const reservation = await transaction.paidServiceReservation.findUnique({ where: { orderId } });
    const needsReview = !listing || listing.userId !== order.userId || !reservation ||
      (order.service === "placement" && (listing.isPaidPlacement || hasPlacementTime(listing, now)));
    if (needsReview || !listing) {
      await releaseReservation(transaction, orderId);
      console.error(`Paid service order ${order.id} requires manual review`);
      return transaction.paidServiceOrder.update({
        where: { id: orderId }, data: { ...snapshot, status: "review", paidAt: now },
      });
    }
    const visible = listing.status === "approved" && !listing.isPaused;
    if (order.service === "placement") {
      await transaction.listing.update({
        where: { id: listing.id }, data: newPlacementListingUpdate(now, visible, order.placementDurationDays),
      });
    } else if (visible) {
      await transaction.listing.update({
        where: { id: listing.id }, data: { sortAt: now, lastRefreshedAt: now, bumpedAt: now },
      });
    }
    const fulfilled = order.service === "placement" || visible;
    if (fulfilled) await releaseReservation(transaction, orderId);
    return transaction.paidServiceOrder.update({
      where: { id: orderId },
      data: { ...snapshot, status: "paid", paidAt: now, fulfilledAt: fulfilled ? now : null },
    });
  });
}

export async function reconcilePaidServiceOrder(
  orderId: string,
  validateProvider?: (provider: GatewayOrder) => boolean,
): Promise<PaidServiceOrder> {
  const config = gmpayTestConfig();
  if (!config) throw new PaidServiceError("Оплата пока недоступна", 503);
  const order = await prisma.paidServiceOrder.findUnique({ where: { id: orderId } });
  if (!order) throw new PaidServiceError("Счёт не найден", 404);
  if (order.status === "paid" || order.status === "review") return order;
  const existing = await queryGmpayOrder(config, order);
  if (!existing && validateProvider) {
    throw new Error("GMPay order not found while verifying a notification");
  }
  if (!existing && order.status === "closed") return order;
  if (!existing && order.status !== "creating") {
    throw new Error("GMPay no longer has the previously created order");
  }
  const provider = existing ?? await createGmpayOrder(config, order);
  if (validateProvider && !validateProvider(provider)) {
    throw new PaidServiceError("Уведомление не соответствует счёту", 400);
  }
  return applyProviderState(order.id, provider);
}

export async function processPaidServiceOrders(): Promise<void> {
  if (!gmpayTestConfig()) return;
  const pending = await prisma.paidServiceOrder.findMany({
    where: { status: { in: ["creating", "pending"] } },
    select: { id: true },
    orderBy: { updatedAt: "asc" },
    take: 20,
  });
  for (const order of pending) {
    try {
      await reconcilePaidServiceOrder(order.id);
    } catch (error) {
      console.error(`Could not reconcile paid service order ${order.id}`, error);
      await prisma.paidServiceOrder.updateMany({
        where: { id: order.id, status: { in: ["creating", "pending"] } },
        data: { updatedAt: new Date() },
      });
    }
  }
  const queued = await prisma.paidServiceReservation.findMany({
    where: {
      service: "bump",
      listing: { status: "approved", isPaused: false },
      order: { status: "paid", fulfilledAt: null },
    },
    select: { orderId: true },
    take: 20,
  });
  for (const reservation of queued) {
    await fulfillQueuedPaidBump(reservation.orderId);
  }
}

export async function fulfillQueuedPaidBump(orderId: string): Promise<void> {
  const initial = await prisma.paidServiceOrder.findUnique({ where: { id: orderId } });
  if (!initial || initial.service !== "bump" || initial.status !== "paid" || initial.fulfilledAt) return;
  await prisma.$transaction(async (transaction) => {
    await lockListing(transaction, initial.listingId);
    await transaction.$queryRaw`SELECT id FROM paid_service_orders WHERE id = ${orderId} FOR UPDATE`;
    const order = await transaction.paidServiceOrder.findUniqueOrThrow({ where: { id: orderId } });
    if (order.status !== "paid" || order.fulfilledAt) return;
    const listing = await transaction.listing.findUnique({ where: { id: order.listingId } });
    if (!listing || listing.userId !== order.userId) {
      await releaseReservation(transaction, order.id);
      await transaction.paidServiceOrder.update({ where: { id: order.id }, data: { status: "review" } });
      console.error(`Paid service order ${order.id} requires manual review`);
      return;
    }
    if (listing.status !== "approved" || listing.isPaused) return;
    const now = new Date();
    await transaction.listing.update({ where: { id: listing.id }, data: { sortAt: now, lastRefreshedAt: now, bumpedAt: now } });
    await transaction.paidServiceOrder.update({ where: { id: order.id }, data: { fulfilledAt: now } });
    await releaseReservation(transaction, order.id);
  });
}

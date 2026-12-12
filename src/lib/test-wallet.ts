import { randomUUID } from "node:crypto";
import type { PaidService, Prisma, WalletTopup } from "@/generated/prisma/client";
import { createGmpayOrder, gmpayTestConfig, queryGmpayOrder, type GatewayOrder } from "@/lib/gmpay-test-gateway";
import { gmpayDecimalUnits, sameGmpayAmount } from "@/lib/gmpay-signature";
import { hasPlacementTime, newPlacementPeriod } from "@/lib/paid-placement";
import { lockListing } from "@/lib/paid-service-locking";
import { PaidServiceError } from "@/lib/paid-service-orders";
import { prisma } from "@/lib/prisma";

const MAX_BALANCE_MINOR = 2_000_000_000;

async function lockWallet(transaction: Prisma.TransactionClient, userId: number) {
  await transaction.$queryRaw`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`;
  await transaction.wallet.upsert({
    where: { userId },
    create: { userId },
    update: {},
  });
  return transaction.wallet.findUniqueOrThrow({ where: { userId } });
}

export async function createWalletTopup(userId: number, id: string, amountMinor: number) {
  if (!gmpayTestConfig()) throw new PaidServiceError("РўРµСЃС‚РѕРІР°СЏ РѕРїР»Р°С‚Р° РїРѕРєР° РЅРµРґРѕСЃС‚СѓРїРЅР°", 503);
  if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0 || amountMinor > 100_000_000) {
    throw new PaidServiceError("РќРµРєРѕСЂСЂРµРєС‚РЅР°СЏ СЃСѓРјРјР° РїРѕРїРѕР»РЅРµРЅРёСЏ", 400);
  }
  return prisma.$transaction(async (transaction) => {
    await lockWallet(transaction, userId);
    const existing = await transaction.walletTopup.findUnique({ where: { id } });
    if (existing) {
      if (existing.userId !== userId || existing.amountMinor !== amountMinor) {
        throw new PaidServiceError("РРґРµРЅС‚РёС„РёРєР°С‚РѕСЂ РїРѕРїРѕР»РЅРµРЅРёСЏ СѓР¶Рµ РёСЃРїРѕР»СЊР·СѓРµС‚СЃСЏ", 409);
      }
      return existing;
    }
    if (await transaction.paidServiceOrder.findUnique({ where: { id }, select: { id: true } })) {
      throw new PaidServiceError("РРґРµРЅС‚РёС„РёРєР°С‚РѕСЂ РїРѕРїРѕР»РЅРµРЅРёСЏ СѓР¶Рµ РёСЃРїРѕР»СЊР·СѓРµС‚СЃСЏ", 409);
    }
    return transaction.walletTopup.create({ data: { id, userId, amountMinor } });
  }, { isolationLevel: "ReadCommitted" });
}

function sameSnapshot(order: WalletTopup, provider: GatewayOrder) {
  // A selectable order stores a zero amount until the payer picks a network.
  const storedAmount = order.actualAmount && !sameGmpayAmount(order.actualAmount, "0", 6) ? order.actualAmount : null;
  return (!order.tradeId || order.tradeId === provider.trade_id) &&
    (!storedAmount || !provider.actual_amount || sameGmpayAmount(storedAmount, provider.actual_amount, 6)) &&
    (!order.receiveAddress || !provider.receive_address || order.receiveAddress === provider.receive_address) &&
    (!order.paymentUrl || order.paymentUrl === provider.payment_url);
}

async function applyTopupState(id: string, provider: GatewayOrder) {
  const identity = await prisma.walletTopup.findUniqueOrThrow({ where: { id } });
  return prisma.$transaction(async (transaction) => {
    const wallet = await lockWallet(transaction, identity.userId);
    await transaction.$queryRaw`SELECT id FROM wallet_topups WHERE id = ${id} FOR UPDATE`;
    const order = await transaction.walletTopup.findUniqueOrThrow({ where: { id } });
    if (!sameSnapshot(order, provider)) throw new Error("GMPay top-up snapshot changed");
    if (order.status === "review") return order;
    if (order.status === "paid") {
      if (provider.status !== 2 || provider.status_detail !== "paid") {
        console.error(`Previously credited wallet top-up ${id} changed state and requires manual review`);
        return transaction.walletTopup.update({ where: { id }, data: { status: "review" } });
      }
      return order;
    }
    const snapshot = {
      tradeId: provider.trade_id,
      actualAmount: provider.actual_amount || null,
      receiveAddress: provider.receive_address || null,
      paymentUrl: provider.payment_url,
      expiresAt: new Date(provider.expiration_time * 1000),
    };
    // Status 4 means the payer has not chosen a network yet.
    if ((provider.status === 1 || provider.status === 4) && provider.status_detail !== "overpaid") {
      return transaction.walletTopup.update({ where: { id }, data: { ...snapshot, status: "pending" } });
    }
    // A closed order that still shows a payable amount may have received funds.
    if (provider.status === 3) {
      const received = gmpayDecimalUnits(provider.actual_amount, 6);
      if (received === null || received === BigInt(0)) {
        return transaction.walletTopup.update({ where: { id }, data: { ...snapshot, status: "closed" } });
      }
      console.error(`Closed wallet top-up ${id} reports a payable amount and requires manual review`);
      return transaction.walletTopup.update({ where: { id }, data: { ...snapshot, status: "review" } });
    }
    if (provider.status !== 2 || provider.status_detail !== "paid" ||
        order.amountMinor <= 0 || order.amountMinor > 100_000_000 || wallet.balanceMinor < 0 ||
        wallet.balanceMinor > MAX_BALANCE_MINOR - order.amountMinor) {
      console.error(`Wallet top-up ${id} requires manual review`);
      return transaction.walletTopup.update({ where: { id }, data: { ...snapshot, status: "review" } });
    }
    const balanceMinor = wallet.balanceMinor + order.amountMinor;
    await transaction.wallet.update({ where: { userId: order.userId }, data: { balanceMinor } });
    await transaction.walletTransaction.create({
      data: { id: randomUUID(), topupId: id, userId: order.userId, kind: "topup", amountMinor: order.amountMinor, balanceAfterMinor: balanceMinor },
    });
    return transaction.walletTopup.update({
      where: { id }, data: { ...snapshot, status: "paid", paidAt: new Date() },
    });
  }, { isolationLevel: "ReadCommitted" });
}

export async function reconcileWalletTopup(id: string, validateProvider?: (provider: GatewayOrder) => boolean) {
  const config = gmpayTestConfig();
  if (!config) throw new PaidServiceError("РўРµСЃС‚РѕРІР°СЏ РѕРїР»Р°С‚Р° РїРѕРєР° РЅРµРґРѕСЃС‚СѓРїРЅР°", 503);
  const order = await prisma.walletTopup.findUnique({ where: { id } });
  if (!order) throw new PaidServiceError("РЎС‡С‘С‚ РЅРµ РЅР°Р№РґРµРЅ", 404);
  if (order.status === "review") return order;
  const expected = { id, currency: "USD", amountMinor: order.amountMinor };
  const existing = await queryGmpayOrder(config, expected);
  if (!existing && (validateProvider || order.status !== "creating")) {
    throw new Error("GMPay top-up not found during reconciliation");
  }
  const provider = existing ?? await createGmpayOrder(config, expected);
  if (validateProvider && !validateProvider(provider)) {
    throw new PaidServiceError("РЈРІРµРґРѕРјР»РµРЅРёРµ РЅРµ СЃРѕРѕС‚РІРµС‚СЃС‚РІСѓРµС‚ СЃС‡С‘С‚Сѓ", 400);
  }
  return applyTopupState(id, provider);
}

export async function processWalletTopups() {
  if (!gmpayTestConfig()) return;
  const orders = await prisma.walletTopup.findMany({
    where: { status: { in: ["creating", "pending"] } },
    select: { id: true },
    orderBy: { updatedAt: "asc" },
    take: 20,
  });
  for (const order of orders) {
    try {
      await reconcileWalletTopup(order.id);
    } catch (error) {
      console.error(`Could not reconcile Wallet top-up ${order.id}`, error);
      await prisma.walletTopup.updateMany({
        where: { id: order.id, status: { in: ["creating", "pending"] } },
        data: { updatedAt: new Date() },
      });
    }
  }
}

export async function purchaseWithWallet(
  userId: number, id: string, listingId: number, service: PaidService, amountMinor: number,
) {
  if (!gmpayTestConfig()) throw new PaidServiceError("РўРµСЃС‚РѕРІР°СЏ РѕРїР»Р°С‚Р° РїРѕРєР° РЅРµРґРѕСЃС‚СѓРїРЅР°", 503);
  return prisma.$transaction(async (transaction) => {
    const wallet = await lockWallet(transaction, userId);
    const previous = await transaction.walletTransaction.findUnique({ where: { id } });
    if (previous) {
      if (previous.userId !== userId || previous.kind !== service ||
          previous.listingId !== listingId || previous.amountMinor !== -amountMinor) {
        throw new PaidServiceError("РРґРµРЅС‚РёС„РёРєР°С‚РѕСЂ РїРѕРєСѓРїРєРё СѓР¶Рµ РёСЃРїРѕР»СЊР·СѓРµС‚СЃСЏ", 409);
      }
      return previous;
    }
    await lockListing(transaction, listingId);
    const listing = await transaction.listing.findUnique({ where: { id: listingId } });
    if (!listing || listing.userId !== userId) throw new PaidServiceError("РћР±СЉСЏРІР»РµРЅРёРµ РЅРµ РЅР°Р№РґРµРЅРѕ", 404);
    if (listing.status !== "approved" || listing.isPaused) {
      throw new PaidServiceError("РЈСЃР»СѓРіР° РґРѕСЃС‚СѓРїРЅР° С‚РѕР»СЊРєРѕ РґР»СЏ РѕРїСѓР±Р»РёРєРѕРІР°РЅРЅРѕРіРѕ РѕР±СЉСЏРІР»РµРЅРёСЏ", 409);
    }
    const reservation = await transaction.paidServiceReservation.findUnique({
      where: { listingId_service: { listingId, service } },
    });
    const review = await transaction.paidServiceOrder.findFirst({
      where: { userId, listingId, service, status: "review" }, select: { id: true },
    });
    if (reservation || review) throw new PaidServiceError("РџСЂРµРґС‹РґСѓС‰РёР№ РїР»Р°С‚С‘Р¶ РµС‰С‘ РЅРµ Р·Р°РІРµСЂС€С‘РЅ", 409);
    const now = new Date();
    if (service === "placement" && (listing.isPaidPlacement || hasPlacementTime(listing, now))) {
      throw new PaidServiceError("РћР±СЉСЏРІР»РµРЅРёРµ СѓР¶Рµ СЂР°Р·РјРµС‰РµРЅРѕ РІ СЂРµРєР»Р°РјРЅРѕРј Р±Р»РѕРєРµ", 409);
    }
    const settings = await transaction.paidServiceSettings.findUnique({ where: { id: 1 } });
    const price = service === "placement" ? settings?.placementPriceMinor : settings?.bumpPriceMinor;
    if (!settings || settings.currency !== "USD" || price == null ||
        price <= 0 || price > 100_000_000) {
      throw new PaidServiceError("РЈСЃР»СѓРіР° РЅРµРґРѕСЃС‚СѓРїРЅР°: Р°РґРјРёРЅРёСЃС‚СЂР°С‚РѕСЂ РґРѕР»Р¶РµРЅ СѓСЃС‚Р°РЅРѕРІРёС‚СЊ С†РµРЅСѓ РІ USD", 409);
    }
    if (price !== amountMinor) throw new PaidServiceError("Р¦РµРЅР° РёР·РјРµРЅРёР»Р°СЃСЊ. РћР±РЅРѕРІРёС‚Рµ СЃС‚СЂР°РЅРёС†Сѓ", 409);
    if (wallet.balanceMinor < price) throw new PaidServiceError("РќРµРґРѕСЃС‚Р°С‚РѕС‡РЅРѕ СЃСЂРµРґСЃС‚РІ. РџРѕРїРѕР»РЅРёС‚Рµ РєРѕС€РµР»С‘Рє", 402);
    const balanceMinor = wallet.balanceMinor - price;
    await transaction.wallet.update({ where: { userId }, data: { balanceMinor } });
    await transaction.listing.update({
      where: { id: listingId },
      data: service === "placement"
        ? newPlacementPeriod(now, true)
        : { sortAt: now, lastRefreshedAt: now, bumpedAt: now },
    });
    return transaction.walletTransaction.create({
      data: { id, userId, kind: service, listingId, amountMinor: -price, balanceAfterMinor: balanceMinor },
    });
  }, { isolationLevel: "ReadCommitted" });
}

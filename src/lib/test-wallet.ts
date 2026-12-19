import { createHash, randomUUID } from "node:crypto";
import { Prisma, type PaidService, type WalletTopup } from "@/generated/prisma/client";
import { createGmpayOrder, gmpayTestConfig, queryGmpayOrder, type GatewayOrder } from "@/lib/gmpay-test-gateway";
import { gmpayDecimalUnits, sameGmpayAmount } from "@/lib/gmpay-signature";
import { hasPlacementTime, newPlacementListingUpdate } from "@/lib/paid-placement";
import { hasFreePlacementSlot, lockPlacementSlots } from "@/lib/paid-placement-slots";
import { lockListing } from "@/lib/paid-service-locking";
import { PaidServiceError } from "@/lib/paid-service-orders";
import { prisma } from "@/lib/prisma";

const MAX_BALANCE_MINOR = 2_000_000_000;
const CLOSED_RECHECK_INTERVAL_MS = 15 * 60 * 1000;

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
  if (!gmpayTestConfig()) throw new PaidServiceError("Тестовая оплата пока недоступна", 503);
  if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0 || amountMinor > 100_000_000) {
    throw new PaidServiceError("Некорректная сумма пополнения", 400);
  }
  return prisma.$transaction(async (transaction) => {
    const settings = await transaction.paidServiceSettings.findUnique({
      where: { id: 1 },
      select: { walletTopupsEnabled: true },
    });
    if (settings?.walletTopupsEnabled === false) {
      throw new PaidServiceError("Пополнение кошелька временно отключено администратором", 409);
    }
    await lockWallet(transaction, userId);
    const existing = await transaction.walletTopup.findUnique({ where: { id } });
    if (existing) {
      if (existing.userId !== userId || existing.amountMinor !== amountMinor) {
        throw new PaidServiceError("Идентификатор пополнения уже используется", 409);
      }
      return existing;
    }
    if (await transaction.paidServiceOrder.findUnique({ where: { id }, select: { id: true } })) {
      throw new PaidServiceError("Идентификатор пополнения уже используется", 409);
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

function hasGatewayPaymentEvidence(provider: GatewayOrder) {
  return provider.status === 2 ||
    ["confirming", "partially_paid", "overpaid"].includes(provider.status_detail ?? "");
}

async function applyTopupState(id: string, provider: GatewayOrder) {
  const identity = await prisma.walletTopup.findUniqueOrThrow({ where: { id } });
  return prisma.$transaction(async (transaction) => {
    const wallet = await lockWallet(transaction, identity.userId);
    await transaction.$queryRaw`SELECT id FROM wallet_topups WHERE id = ${id} FOR UPDATE`;
    const order = await transaction.walletTopup.findUniqueOrThrow({ where: { id } });
    if (!sameSnapshot(order, provider)) throw new Error("GMPay top-up snapshot changed");
    if (order.status === "review") return order;
    if (order.status === "closed" && order.reviewClosedAt) {
      if (provider.status === 3 && provider.status_detail === "expired") return order;
      return transaction.walletTopup.update({
        where: { id },
        data: {
          status: "review", reviewEventVersion: { increment: 1 },
          ...(hasGatewayPaymentEvidence(provider) ? { paymentEvidence: true } : {}),
        },
      });
    }
    if (order.status === "paid") {
      const manualCredit = await transaction.walletTopupManualCredit.findUnique({ where: { topupId: id } });
      if (manualCredit && provider.status === manualCredit.gatewayStatus &&
          (provider.status_detail ?? null) === manualCredit.gatewayStatusDetail) return order;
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
      ...(hasGatewayPaymentEvidence(provider) ? { paymentEvidence: true } : {}),
    };
    // Status 4 means the payer has not chosen a network yet.
    if ((provider.status === 1 || provider.status === 4) && provider.status_detail !== "overpaid") {
      return transaction.walletTopup.update({ where: { id }, data: { ...snapshot, status: "pending" } });
    }
    // The payable amount is not the amount received; selected closed orders need review.
    if (provider.status === 3) {
      const payable = gmpayDecimalUnits(provider.actual_amount, 6);
      if (payable === null || payable === BigInt(0)) {
        return transaction.walletTopup.update({ where: { id }, data: { ...snapshot, status: "closed" } });
      }
      console.error(`Closed wallet top-up ${id} has a selected payment method and requires manual review`);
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
  if (!config) throw new PaidServiceError("Тестовая оплата пока недоступна", 503);
  const order = await prisma.walletTopup.findUnique({ where: { id } });
  if (!order) throw new PaidServiceError("Счёт не найден", 404);
  if (order.status === "review") return order;
  const expected = { id, currency: "USD", amountMinor: order.amountMinor };
  const existing = await queryGmpayOrder(config, expected);
  if (!existing && order.status === "creating" && order.isHidden && !validateProvider) {
    await prisma.walletTopup.updateMany({
      where: { id, status: "creating", isHidden: true },
      data: { updatedAt: new Date() },
    });
    return order;
  }
  if (!existing && (validateProvider || order.status !== "creating")) {
    throw new Error("GMPay top-up not found during reconciliation");
  }
  const provider = existing ?? await createGmpayOrder(config, expected);
  if (validateProvider && !validateProvider(provider)) {
    throw new PaidServiceError("Уведомление не соответствует счёту", 400);
  }
  return applyTopupState(id, provider);
}

export async function closeReviewedWalletTopup(id: string, adminUserId: number) {
  const order = await prisma.walletTopup.findUnique({ where: { id } });
  if (!order) throw new PaidServiceError("Счёт пополнения не найден", 404);
  if (order.status !== "review") throw new PaidServiceError("Счёт больше не ожидает проверки", 409);
  if (order.paymentEvidence || order.paidAt) {
    throw new PaidServiceError("По счёту обнаружен платёж; закрытие как неоплаченного невозможно", 409);
  }

  const config = gmpayTestConfig();
  if (!config) throw new PaidServiceError("Проверка GMPay недоступна", 503);
  const provider = await queryGmpayOrder(config, { id, currency: "USD", amountMinor: order.amountMinor });
  if (!provider) throw new PaidServiceError("Счёт не найден в GMPay; закрытие невозможно", 409);
  if (!order.tradeId || !sameSnapshot(order, provider)) {
    throw new PaidServiceError("Данные GMPay не совпадают со счётом; требуется проверка", 409);
  }
  if (hasGatewayPaymentEvidence(provider)) {
    await prisma.walletTopup.updateMany({
      where: { id, status: "review" },
      data: { paymentEvidence: true, reviewEventVersion: { increment: 1 } },
    });
    throw new PaidServiceError("GMPay сообщает о платеже; закрытие как неоплаченного невозможно", 409);
  }
  if (provider.status !== 3 || provider.status_detail !== "expired" ||
      provider.expiration_time * 1000 > Date.now()) {
    throw new PaidServiceError("GMPay не подтверждает, что срок счёта истёк", 409);
  }

  return prisma.$transaction(async (transaction) => {
    await transaction.$queryRaw`SELECT id FROM wallet_topups WHERE id = ${id} FOR UPDATE`;
    const current = await transaction.walletTopup.findUniqueOrThrow({ where: { id } });
    if (current.status !== "review" || current.reviewEventVersion !== order.reviewEventVersion ||
        !current.tradeId || !sameSnapshot(current, provider)) {
      throw new PaidServiceError("Состояние счёта изменилось. Проверьте его заново", 409);
    }
    if (current.paymentEvidence || current.paidAt ||
        await transaction.walletTransaction.findUnique({ where: { topupId: id } })) {
      throw new PaidServiceError("По счёту обнаружен платёж; закрытие как неоплаченного невозможно", 409);
    }
    const now = new Date();
    await transaction.walletTopupReviewClosure.create({
      data: {
        id: randomUUID(), topupId: id, adminUserId,
        gatewayTradeId: provider.trade_id,
        gatewayExpiresAt: new Date(provider.expiration_time * 1000),
        createdAt: now,
      },
    });
    return transaction.walletTopup.update({
      where: { id }, data: { status: "closed", reviewClosedAt: now, reviewCheckedAt: now },
    });
  }, { isolationLevel: "ReadCommitted" });
}

function normalizeManualPaymentHash(network: string, value: string) {
  const hash = value.trim();
  if (network === "tron" && /^(?:0x)?[0-9a-f]{64}$/i.test(hash)) {
    return hash.replace(/^0x/i, "").toLowerCase();
  }
  if (["ethereum", "bsc", "polygon"].includes(network) && /^0x[0-9a-f]{64}$/i.test(hash)) {
    return hash.toLowerCase();
  }
  if (network === "solana" && /^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(hash)) {
    const alphabet = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
    let value = BigInt(0);
    for (const character of hash) value = value * BigInt(58) + BigInt(alphabet.indexOf(character));
    let byteLength = hash.match(/^1*/)?.[0].length ?? 0;
    while (value > BigInt(0)) {
      byteLength++;
      value >>= BigInt(8);
    }
    if (byteLength === 64) return hash;
  }
  throw new PaidServiceError("Некорректный хеш перевода для выбранной сети", 400);
}

export async function creditReviewedWalletTopup(
  id: string, adminUserId: number, network: string, transactionHash: string,
) {
  const hash = normalizeManualPaymentHash(network, transactionHash);
  const transactionKey = createHash("sha256").update(`${network}\0${hash}`).digest("hex");
  const order = await prisma.walletTopup.findUnique({ where: { id } });
  if (!order) throw new PaidServiceError("Счёт пополнения не найден", 404);
  if (order.status !== "review") throw new PaidServiceError("Счёт больше не ожидает проверки", 409);

  const config = gmpayTestConfig();
  if (!config) throw new PaidServiceError("Проверка GMPay недоступна", 503);
  const provider = await queryGmpayOrder(config, { id, currency: "USD", amountMinor: order.amountMinor });
  if (!provider || !order.tradeId || !sameSnapshot(order, provider) ||
      provider.network !== network || provider.token !== "USDT" ||
      !provider.receive_address || !provider.actual_amount) {
    throw new PaidServiceError("Данные GMPay или сеть не совпадают со счётом; требуется проверка", 409);
  }
  if (["partially_paid", "confirming", "overpaid", "refunded"].includes(provider.status_detail ?? "")) {
    throw new PaidServiceError("Статус GMPay требует отдельного решения; ручное зачисление недоступно", 409);
  }

  try {
    return await prisma.$transaction(async (transaction) => {
      const wallet = await lockWallet(transaction, order.userId);
      await transaction.$queryRaw`SELECT id FROM wallet_topups WHERE id = ${id} FOR UPDATE`;
      const current = await transaction.walletTopup.findUniqueOrThrow({ where: { id } });
      if (current.status !== "review" || current.reviewEventVersion !== order.reviewEventVersion ||
          current.userId !== order.userId || current.amountMinor !== order.amountMinor ||
          !current.tradeId || !sameSnapshot(current, provider)) {
        throw new PaidServiceError("Состояние счёта изменилось. Проверьте его заново", 409);
      }
      if (current.paidAt || await transaction.walletTransaction.findUnique({ where: { topupId: id } })) {
        throw new PaidServiceError("По этому счёту уже было зачисление", 409);
      }
      if (await transaction.walletTopupManualCredit.findUnique({ where: { transactionKey } })) {
        throw new PaidServiceError("Этот перевод уже использован для ручного зачисления", 409);
      }
      if (current.amountMinor <= 0 || current.amountMinor > 100_000_000 ||
          wallet.balanceMinor < 0 || wallet.balanceMinor > MAX_BALANCE_MINOR - current.amountMinor) {
        throw new PaidServiceError("Невозможно зачислить эту сумму на баланс", 409);
      }
      const now = new Date();
      const balanceMinor = wallet.balanceMinor + current.amountMinor;
      await transaction.walletTopupManualCredit.create({
        data: {
          id: randomUUID(), topupId: id, adminUserId, network, transactionHash: hash, transactionKey,
          gatewayTradeId: provider.trade_id, gatewayStatus: provider.status,
          gatewayStatusDetail: provider.status_detail ?? null,
          gatewayPaymentAmount: provider.actual_amount, gatewayReceiveAddress: provider.receive_address,
          createdAt: now,
        },
      });
      await transaction.wallet.update({ where: { userId: current.userId }, data: { balanceMinor } });
      await transaction.walletTransaction.create({
        data: {
          id: randomUUID(), topupId: id, userId: current.userId, kind: "topup",
          amountMinor: current.amountMinor, balanceAfterMinor: balanceMinor, createdAt: now,
        },
      });
      return transaction.walletTopup.update({
        where: { id }, data: { status: "paid", paidAt: now, paymentEvidence: true },
      });
    }, { isolationLevel: "ReadCommitted" });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002" &&
        await prisma.walletTopupManualCredit.findUnique({ where: { transactionKey } })) {
      throw new PaidServiceError("Этот перевод уже использован для ручного зачисления", 409);
    }
    throw error;
  }
}

export async function recordReviewedTopupNotification(
  id: string, tradeId: string, paymentSignal: boolean, paymentEvidence: boolean,
) {
  return prisma.$transaction(async (transaction) => {
    await transaction.$queryRaw`SELECT id FROM wallet_topups WHERE id = ${id} FOR UPDATE`;
    const order = await transaction.walletTopup.findUniqueOrThrow({ where: { id } });
    if (order.tradeId && order.tradeId !== tradeId) {
      throw new PaidServiceError("Уведомление не соответствует счёту", 400);
    }
    if (order.status === "review") {
      await transaction.walletTopup.update({
        where: { id },
        data: { reviewEventVersion: { increment: 1 }, ...(paymentEvidence ? { paymentEvidence: true } : {}) },
      });
      return true;
    }
    if (order.status === "closed" && order.reviewClosedAt) {
      if (paymentSignal) {
        await transaction.walletTopup.update({
          where: { id },
          data: { status: "review", reviewEventVersion: { increment: 1 }, ...(paymentEvidence ? { paymentEvidence: true } : {}) },
        });
      }
      return true;
    }
    if (paymentEvidence && !order.paymentEvidence) {
      await transaction.walletTopup.update({ where: { id }, data: { paymentEvidence: true } });
    }
    return false;
  }, { isolationLevel: "ReadCommitted" });
}

async function recheckClosedWalletTopup(id: string) {
  const order = await prisma.walletTopup.findUniqueOrThrow({ where: { id } });
  if (order.status !== "closed" || !order.reviewClosedAt) return;
  const closedAt = order.reviewClosedAt;
  const config = gmpayTestConfig();
  if (!config) throw new PaidServiceError("Проверка GMPay недоступна", 503);
  const provider = await queryGmpayOrder(config, { id, currency: "USD", amountMinor: order.amountMinor });
  if (!provider || !order.tradeId || !sameSnapshot(order, provider)) {
    throw new Error("GMPay closed top-up does not match the stored snapshot");
  }
  await prisma.$transaction(async (transaction) => {
    await transaction.$queryRaw`SELECT id FROM wallet_topups WHERE id = ${id} FOR UPDATE`;
    const current = await transaction.walletTopup.findUniqueOrThrow({ where: { id } });
    if (current.status !== "closed" || !current.reviewClosedAt ||
        current.reviewClosedAt.getTime() !== closedAt.getTime() ||
        current.reviewEventVersion !== order.reviewEventVersion) return;
    if (!sameSnapshot(current, provider)) throw new Error("GMPay top-up snapshot changed");
    const needsReview = provider.status !== 3 || provider.status_detail !== "expired";
    const paymentEvidence = hasGatewayPaymentEvidence(provider);
    await transaction.walletTopup.update({
      where: { id },
      data: {
        reviewCheckedAt: new Date(),
        ...(needsReview ? { status: "review", reviewEventVersion: { increment: 1 } } : {}),
        ...(paymentEvidence ? { paymentEvidence: true } : {}),
      },
    });
  }, { isolationLevel: "ReadCommitted" });
}

export async function hideWalletTopup(userId: number, id: string) {
  const identity = await prisma.walletTopup.findUnique({
    where: { id },
    select: { id: true, userId: true, status: true },
  });
  if (!identity) throw new PaidServiceError("Счёт пополнения не найден", 404);
  if (identity.userId !== userId) throw new PaidServiceError("Счёт пополнения не принадлежит этому пользователю", 403);
  if (identity.status === "paid") {
    throw new PaidServiceError("Оплаченное пополнение скрыть нельзя", 409);
  }
  if (identity.status === "review") {
    throw new PaidServiceError("Пополнение требует проверки администратором", 409);
  }
  if (identity.status === "closed") return identity;

  return prisma.$transaction(async (transaction) => {
    await transaction.$queryRaw`SELECT id FROM wallet_topups WHERE id = ${id} FOR UPDATE`;
    const order = await transaction.walletTopup.findUniqueOrThrow({ where: { id } });
    if (order.userId !== userId) {
      throw new PaidServiceError("Счёт пополнения не принадлежит этому пользователю", 403);
    }
    if (order.status === "paid") {
      throw new PaidServiceError("Оплаченное пополнение скрыть нельзя", 409);
    }
    if (order.status === "review") {
      throw new PaidServiceError("Пополнение требует проверки администратором", 409);
    }
    if (order.status === "closed") return order;
    return transaction.walletTopup.update({
      where: { id },
      data: { isHidden: true },
    });
  }, { isolationLevel: "ReadCommitted" });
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
  const closed = await prisma.walletTopup.findMany({
    where: {
      status: "closed",
      reviewClosedAt: { not: null },
      OR: [{ reviewCheckedAt: null }, { reviewCheckedAt: { lte: new Date(Date.now() - CLOSED_RECHECK_INTERVAL_MS) } }],
    },
    select: { id: true, reviewClosedAt: true },
    orderBy: { reviewCheckedAt: "asc" },
    take: 5,
  });
  for (const order of closed) {
    try {
      await recheckClosedWalletTopup(order.id);
    } catch (error) {
      console.error(`Could not recheck closed Wallet top-up ${order.id}`, error);
      await prisma.walletTopup.updateMany({
        where: { id: order.id, status: "closed", reviewClosedAt: order.reviewClosedAt },
        data: { reviewCheckedAt: new Date() },
      });
    }
  }
}

export async function purchaseWithWallet(
  userId: number, id: string, listingId: number, service: PaidService, amountMinor: number,
  expectedPlacementDurationDays?: number,
) {
  if (!gmpayTestConfig()) throw new PaidServiceError("Тестовая оплата пока недоступна", 503);
  return prisma.$transaction(async (transaction) => {
    const wallet = await lockWallet(transaction, userId);
    const previous = await transaction.walletTransaction.findUnique({ where: { id } });
    if (previous) {
      if (previous.userId !== userId || previous.kind !== service ||
          previous.listingId !== listingId || previous.amountMinor !== -amountMinor ||
          (service === "placement" && previous.placementDurationDays !== expectedPlacementDurationDays)) {
        throw new PaidServiceError("Идентификатор покупки уже используется", 409);
      }
      return previous;
    }
    await lockListing(transaction, listingId);
    const listing = await transaction.listing.findUnique({ where: { id: listingId } });
    if (!listing || listing.userId !== userId) throw new PaidServiceError("Объявление не найдено", 404);
    if (listing.status !== "approved" || listing.isPaused) {
      throw new PaidServiceError("Услуга доступна только для опубликованного объявления", 409);
    }
    const reservation = await transaction.paidServiceReservation.findUnique({
      where: { listingId_service: { listingId, service } },
    });
    const review = await transaction.paidServiceOrder.findFirst({
      where: { userId, listingId, service, status: "review" }, select: { id: true },
    });
    if (reservation || review) throw new PaidServiceError("Предыдущий платёж ещё не завершён", 409);
    const now = new Date();
    if (service === "placement" && (listing.isPaidPlacement || hasPlacementTime(listing, now))) {
      throw new PaidServiceError("Объявление уже размещено в рекламном блоке", 409);
    }
    if (service === "placement") {
      await lockPlacementSlots(transaction);
      if (!(await hasFreePlacementSlot(transaction, now))) {
        throw new PaidServiceError("Свободных мест в рекламном блоке нет. Попробуйте позже", 409);
      }
    }
    const settings = await transaction.paidServiceSettings.findUnique({ where: { id: 1 } });
    const price = service === "placement" ? settings?.placementPriceMinor : settings?.bumpPriceMinor;
    if (!settings || settings.currency !== "USD" || price == null ||
        price <= 0 || price > 100_000_000) {
      throw new PaidServiceError("Услуга недоступна: администратор должен установить цену в USD", 409);
    }
    if (price !== amountMinor) throw new PaidServiceError("Цена изменилась. Обновите страницу", 409);
    if (service === "placement" && settings.placementDurationDays !== expectedPlacementDurationDays) {
      throw new PaidServiceError("Срок размещения изменился. Обновите страницу и проверьте условия", 409);
    }
    if (wallet.balanceMinor < price) throw new PaidServiceError("Недостаточно средств. Пополните кошелёк", 402);
    const balanceMinor = wallet.balanceMinor - price;
    await transaction.wallet.update({ where: { userId }, data: { balanceMinor } });
    await transaction.listing.update({
      where: { id: listingId },
      data: service === "placement"
        ? newPlacementListingUpdate(now, true, settings.placementDurationDays)
        : { sortAt: now, lastRefreshedAt: now, bumpedAt: now },
    });
    return transaction.walletTransaction.create({
      data: {
        id, userId, kind: service, listingId, amountMinor: -price, balanceAfterMinor: balanceMinor,
        placementDurationDays: service === "placement" ? settings.placementDurationDays : null,
      },
    });
  }, { isolationLevel: "ReadCommitted" });
}

import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";

const databaseUrl = process.env.PAID_SERVICES_TEST_DATABASE_URL;

test("test wallet reconciles top-ups once and serializes service purchases", { skip: !databaseUrl }, async () => {
  assert.ok(databaseUrl);
  const database = new URL(databaseUrl);
  assert.equal(database.hostname, "127.0.0.1");
  assert.equal(database.pathname, "/paid_services_integration_test");
  process.env.DATABASE_URL = databaseUrl;
  process.env.GMPAY_TEST_ENABLED = "true";
  process.env.GMPAY_TEST_PID = "100000000001";
  process.env.GMPAY_TEST_SECRET = "test-only-signing-key";
  const { prisma } = await import("../src/lib/prisma");
  const { createWalletTopup, reconcileWalletTopup, hideWalletTopup, closeReviewedWalletTopup, creditReviewedWalletTopup, processWalletTopups, purchaseWithWallet } = await import("../src/lib/test-wallet");
  const { signGmpay } = await import("../src/lib/gmpay-signature");
  const { POST: webhook } = await import("../src/app/gmpay-test-webhook/route");
  const realFetch = globalThis.fetch;
  type ProviderOrder = {
    trade_id: string; order_id: string; amount: string; currency: string;
    actual_amount: string; receive_address: string; token: string; network: string;
    status: 1 | 2 | 3; status_detail?: "pending" | "partially_paid" | "paid" | "overpaid" | "expired";
    expiration_time: number; payment_url: string;
  };
  const provider = new Map<string, ProviderOrder>();
  let trade = 200;
  let onQuery: ((id: string) => Promise<void>) | undefined;
  globalThis.fetch = async (input, init) => {
    const url = new URL(String(input));
    assert.equal(url.origin, "https://pay-test.leadsbuysell.ru");
    if (url.pathname.endsWith("/query")) {
      const id = url.searchParams.get("order_id") ?? "";
      if (onQuery) await onQuery(id);
      const order = provider.get(id);
      return order ? Response.json({ status_code: 200, data: order }) :
        Response.json({ status_code: 10001, data: null }, { status: 404 });
    }
    assert.ok(url.pathname.endsWith("/create-transaction"));
    const body = JSON.parse(String(init?.body));
    if (provider.has(body.order_id)) return Response.json({ status_code: 10002, data: null }, { status: 400 });
    const order: ProviderOrder = {
      trade_id: String(trade++).padStart(20, "0"), order_id: body.order_id,
      amount: body.amount, currency: body.currency, actual_amount: body.amount,
      receive_address: "test-address", token: "USDT", network: "tron", status: 1,
      status_detail: "pending", expiration_time: Math.floor(Date.now() / 1000) + 3600,
      payment_url: `https://pay-test.leadsbuysell.ru/pay/${body.order_id}`,
    };
    provider.set(order.order_id, order);
    return Response.json({ status_code: 200, data: order });
  };
  function notify(order: ProviderOrder, changes: Record<string, string | number> = {}) {
    const payload = {
      pid: "100000000001", trade_id: order.trade_id, order_id: order.order_id,
      amount: order.amount, actual_amount: order.actual_amount, receive_address: order.receive_address,
      token: order.token, status: order.status, ...changes,
    };
    return webhook(new Request("http://localhost/gmpay-test-webhook", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...payload, signature: signGmpay(payload, "test-only-signing-key") }),
    }));
  }
  try {
    await prisma.paidServiceSettings.upsert({
      where: { id: 1 }, create: { id: 1, currency: "USD", placementPriceMinor: 100, bumpPriceMinor: 50, placementSlots: null, placementDurationDays: 7, walletTopupsEnabled: true },
      update: { currency: "USD", placementPriceMinor: 100, bumpPriceMinor: 50, placementSlots: null, placementDurationDays: 7, walletTopupsEnabled: true },
    });
    await prisma.paidServiceSettings.update({
      where: { id: 1 },
      data: { walletTopupsEnabled: false },
    });
    await assert.rejects(
      () => createWalletTopup(998100, randomUUID(), 100),
      /Пополнение кошелька временно отключено/,
    );
    await prisma.paidServiceSettings.update({
      where: { id: 1 },
      data: { walletTopupsEnabled: true },
    });
    const id = randomUUID();
    await createWalletTopup(998100, id, 150);
    await assert.rejects(() => createWalletTopup(998100, id, 151));
    await reconcileWalletTopup(id);
    const invoice = provider.get(id);
    assert.ok(invoice);
    invoice.status = 2;
    invoice.status_detail = "paid";
    assert.equal((await notify(invoice, { actual_amount: "99" })).status, 400);
    assert.deepEqual((await Promise.all([notify(invoice), notify(invoice)])).map((response) => response.status), [200, 200]);
    assert.equal((await prisma.wallet.findUniqueOrThrow({ where: { userId: 998100 } })).balanceMinor, 150);
    assert.equal(await prisma.walletTransaction.count({ where: { userId: 998100, kind: "topup" } }), 1);
    assert.ok(await prisma.walletTransaction.findUnique({ where: { topupId: id } }));

    const canceledId = randomUUID();
    await createWalletTopup(998100, canceledId, 25);
    await reconcileWalletTopup(canceledId);
    assert.equal((await prisma.walletTopup.findUniqueOrThrow({ where: { id: canceledId } })).status, "pending");
    await hideWalletTopup(998100, canceledId);
    const hidden = await prisma.walletTopup.findUniqueOrThrow({ where: { id: canceledId } });
    assert.equal(hidden.status, "pending");
    assert.equal(hidden.isHidden, true);
    await assert.rejects(
      () => hideWalletTopup(998100, id),
      /Оплаченное пополнение скрыть нельзя/,
    );

    const hiddenCreatingId = randomUUID();
    await createWalletTopup(998100, hiddenCreatingId, 20);
    await hideWalletTopup(998100, hiddenCreatingId);
    await reconcileWalletTopup(hiddenCreatingId);
    assert.equal(provider.has(hiddenCreatingId), false);
    assert.equal((await prisma.walletTopup.findUniqueOrThrow({ where: { id: hiddenCreatingId } })).status, "creating");

    assert.equal((await notify(invoice)).status, 200);
    invoice.status_detail = "overpaid";
    assert.equal((await notify(invoice)).status, 200);
    assert.equal((await prisma.walletTopup.findUniqueOrThrow({ where: { id } })).status, "review");
    assert.equal((await prisma.wallet.findUniqueOrThrow({ where: { userId: 998100 } })).balanceMinor, 150);
    await assert.rejects(() => closeReviewedWalletTopup(id, 998002), /обнаружен платёж/);

    const partialId = randomUUID();
    await createWalletTopup(998100, partialId, 100);
    await reconcileWalletTopup(partialId);
    const partial = provider.get(partialId)!;
    partial.status_detail = "partially_paid";
    await reconcileWalletTopup(partialId);
    assert.equal((await prisma.walletTopup.findUniqueOrThrow({ where: { id: partialId } })).status, "pending");
    await hideWalletTopup(998100, partialId);
    partial.status = 3;
    partial.status_detail = "expired";
    await reconcileWalletTopup(partialId);
    assert.equal((await prisma.walletTopup.findUniqueOrThrow({ where: { id: partialId } })).status, "review");
    await assert.rejects(() => closeReviewedWalletTopup(partialId, 998002), /обнаружен платёж/);

    const reviewId = randomUUID();
    await createWalletTopup(998100, reviewId, 100);
    await reconcileWalletTopup(reviewId);
    const reviewed = provider.get(reviewId)!;
    await prisma.walletTopup.update({ where: { id: reviewId }, data: { status: "review" } });
    await assert.rejects(() => closeReviewedWalletTopup(reviewId, 998002), /срок счёта истёк/);
    reviewed.status = 3;
    reviewed.status_detail = "expired";
    await assert.rejects(() => closeReviewedWalletTopup(reviewId, 998002), /срок счёта истёк/);
    reviewed.expiration_time = Math.floor(Date.now() / 1000) - 60;
    reviewed.currency = "EUR";
    await assert.rejects(() => closeReviewedWalletTopup(reviewId, 998002), /неожиданные параметры/);
    reviewed.currency = "USD";
    provider.delete(reviewId);
    await assert.rejects(() => closeReviewedWalletTopup(reviewId, 998002), /не найден в GMPay/);
    provider.set(reviewId, reviewed);
    assert.equal(await prisma.walletTopupReviewClosure.count({ where: { topupId: reviewId } }), 0);

    let releaseQuery: (() => void) | undefined;
    let startedQuery: (() => void) | undefined;
    const queryStarted = new Promise<void>((resolve) => { startedQuery = resolve; });
    const queryReleased = new Promise<void>((resolve) => { releaseQuery = resolve; });
    onQuery = async (id) => {
      if (id === reviewId) {
        startedQuery?.();
        await queryReleased;
      }
    };
    const closing = closeReviewedWalletTopup(reviewId, 998002);
    await queryStarted;
    assert.equal((await notify(reviewed)).status, 200);
    releaseQuery?.();
    await assert.rejects(closing, /состояние счёта изменилось/i);
    onQuery = undefined;

    const closures = await Promise.allSettled([
      closeReviewedWalletTopup(reviewId, 998002),
      closeReviewedWalletTopup(reviewId, 998002),
    ]);
    assert.equal(closures.filter((result) => result.status === "fulfilled").length, 1);
    assert.equal(closures.filter((result) => result.status === "rejected").length, 1);
    assert.equal((await prisma.walletTopup.findUniqueOrThrow({ where: { id: reviewId } })).status, "closed");
    const closure = await prisma.walletTopupReviewClosure.findFirstOrThrow({ where: { topupId: reviewId } });
    assert.equal(closure.adminUserId, 998002);
    assert.equal(closure.gatewayTradeId, reviewed.trade_id);
    assert.equal((await notify(reviewed)).status, 200);
    assert.equal((await prisma.walletTopup.findUniqueOrThrow({ where: { id: reviewId } })).status, "closed");
    assert.equal((await notify(reviewed, { block_transaction_id: "late-transaction" })).status, 200);
    const reopened = await prisma.walletTopup.findUniqueOrThrow({ where: { id: reviewId } });
    assert.equal(reopened.status, "review");
    assert.equal(reopened.paymentEvidence, true);
    await assert.rejects(() => closeReviewedWalletTopup(reviewId, 998002), /обнаружен платёж/);
    assert.equal(await prisma.walletTopupReviewClosure.count({ where: { topupId: reviewId } }), 1);
    assert.equal(await prisma.walletTransaction.count({ where: { topupId: reviewId } }), 0);

    const recheckId = randomUUID();
    await createWalletTopup(998100, recheckId, 100);
    await reconcileWalletTopup(recheckId);
    const recheck = provider.get(recheckId)!;
    recheck.status = 3;
    recheck.status_detail = "expired";
    recheck.expiration_time = Math.floor(Date.now() / 1000) - 60;
    await reconcileWalletTopup(recheckId);
    await closeReviewedWalletTopup(recheckId, 998002);
    await prisma.walletTopup.update({
      where: { id: recheckId }, data: { reviewCheckedAt: new Date(Date.now() - 16 * 60 * 1000) },
    });
    recheck.status = 2;
    recheck.status_detail = "paid";
    await processWalletTopups();
    const rechecked = await prisma.walletTopup.findUniqueOrThrow({ where: { id: recheckId } });
    assert.equal(rechecked.status, "review");
    assert.equal(rechecked.paymentEvidence, true);
    assert.equal(await prisma.walletTransaction.count({ where: { topupId: recheckId } }), 0);

    const repeatedId = randomUUID();
    await createWalletTopup(998100, repeatedId, 100);
    await reconcileWalletTopup(repeatedId);
    const repeated = provider.get(repeatedId)!;
    repeated.status = 3;
    repeated.status_detail = "expired";
    repeated.expiration_time = Math.floor(Date.now() / 1000) - 60;
    await reconcileWalletTopup(repeatedId);
    await closeReviewedWalletTopup(repeatedId, 998002);
    assert.equal((await notify(repeated, { status: 1 })).status, 200);
    assert.equal((await prisma.walletTopup.findUniqueOrThrow({ where: { id: repeatedId } })).status, "review");
    await closeReviewedWalletTopup(repeatedId, 998002);
    assert.equal(await prisma.walletTopupReviewClosure.count({ where: { topupId: repeatedId } }), 2);
    repeated.status = 2;
    repeated.status_detail = "paid";
    await reconcileWalletTopup(repeatedId);
    assert.equal((await prisma.walletTopup.findUniqueOrThrow({ where: { id: repeatedId } })).status, "review");
    assert.equal(await prisma.walletTransaction.count({ where: { topupId: repeatedId } }), 0);

    const detectedId = randomUUID();
    await createWalletTopup(998100, detectedId, 100);
    await reconcileWalletTopup(detectedId);
    const detected = provider.get(detectedId)!;
    await prisma.walletTopup.update({ where: { id: detectedId }, data: { status: "review" } });
    detected.status_detail = "partially_paid";
    await assert.rejects(() => closeReviewedWalletTopup(detectedId, 998002), /GMPay сообщает о платеже/);
    detected.status = 3;
    detected.status_detail = "expired";
    detected.expiration_time = Math.floor(Date.now() / 1000) - 60;
    await assert.rejects(() => closeReviewedWalletTopup(detectedId, 998002), /обнаружен платёж/);

    const excessId = randomUUID();
    await createWalletTopup(998100, excessId, 100);
    await reconcileWalletTopup(excessId);
    const excess = provider.get(excessId)!;
    excess.status = 2;
    excess.status_detail = "overpaid";
    await reconcileWalletTopup(excessId);
    assert.equal((await prisma.walletTopup.findUniqueOrThrow({ where: { id: excessId } })).status, "review");
    assert.equal((await prisma.wallet.findUniqueOrThrow({ where: { userId: 998100 } })).balanceMinor, 150);

    const unknownId = randomUUID();
    await createWalletTopup(998100, unknownId, 100);
    await reconcileWalletTopup(unknownId);
    const unknown = provider.get(unknownId)!;
    unknown.status = 2;
    delete unknown.status_detail;
    await reconcileWalletTopup(unknownId);
    assert.equal((await prisma.walletTopup.findUniqueOrThrow({ where: { id: unknownId } })).status, "review");

    await prisma.paidServiceSettings.update({ where: { id: 1 }, data: { currency: "EUR" } });
    await assert.rejects(() => purchaseWithWallet(998100, randomUUID(), 998103, "bump", 50));
    assert.equal((await prisma.wallet.findUniqueOrThrow({ where: { userId: 998100 } })).balanceMinor, 150);
    await prisma.paidServiceSettings.update({ where: { id: 1 }, data: { currency: "USD" } });

    const bumpId = randomUUID();
    const before = await prisma.listing.findUniqueOrThrow({ where: { id: 998103 } });
    const results = await Promise.all([
      purchaseWithWallet(998100, bumpId, 998103, "bump", 50),
      purchaseWithWallet(998100, bumpId, 998103, "bump", 50),
    ]);
    assert.equal(results[0].id, results[1].id);
    const bumped = await prisma.listing.findUniqueOrThrow({ where: { id: 998103 } });
    assert.ok(bumped.bumpedAt && bumped.bumpedAt.getTime() > (before.bumpedAt?.getTime() ?? 0));
    assert.ok(bumped.sortAt >= before.sortAt);
    assert.equal((await prisma.wallet.findUniqueOrThrow({ where: { userId: 998100 } })).balanceMinor, 100);
    await assert.rejects(() => purchaseWithWallet(998100, randomUUID(), 998101, "placement", 101, 7));
    await assert.rejects(() => purchaseWithWallet(998100, randomUUID(), 998101, "placement", 100, 10), /Срок размещения изменился/);
    assert.equal((await prisma.wallet.findUniqueOrThrow({ where: { userId: 998100 } })).balanceMinor, 100);
    const purchaseStart = Date.now();
    const placements = await Promise.allSettled([
      purchaseWithWallet(998100, randomUUID(), 998101, "placement", 100, 7),
      purchaseWithWallet(998100, randomUUID(), 998102, "placement", 100, 7),
    ]);
    assert.equal(placements.filter((result) => result.status === "fulfilled").length, 1);
    assert.equal((await prisma.wallet.findUniqueOrThrow({ where: { userId: 998100 } })).balanceMinor, 0);

    // A full advertising block rejects new purchases before any money is taken.
    const placed = await prisma.listing.findFirstOrThrow({
      where: { userId: 998100, paidPlacementUntil: { not: null } },
      select: { id: true, paidPlacementUntil: true },
    });
    assert.ok(placed.paidPlacementUntil!.getTime() >= purchaseStart + 7 * 86400_000);
    assert.ok(placed.paidPlacementUntil!.getTime() <= Date.now() + 7 * 86400_000);
    await prisma.paidServiceSettings.update({ where: { id: 1 }, data: { placementDurationDays: 3 } });
    assert.equal((await prisma.listing.findUniqueOrThrow({ where: { id: placed.id } })).paidPlacementUntil?.getTime(), placed.paidPlacementUntil?.getTime());
    const paidTransaction = await prisma.walletTransaction.findFirstOrThrow({
      where: { userId: 998100, kind: "placement", listingId: placed.id },
    });
    assert.equal(paidTransaction.placementDurationDays, 7);
    assert.equal((await purchaseWithWallet(998100, paidTransaction.id, placed.id, "placement", 100, 7)).id, paidTransaction.id);
    await assert.rejects(() => purchaseWithWallet(998100, paidTransaction.id, placed.id, "placement", 100, 3), /Идентификатор покупки уже используется/);
    const free = placed.id === 998101 ? 998102 : 998101;
    await prisma.paidServiceSettings.update({ where: { id: 1 }, data: { placementSlots: 1 } });
    await assert.rejects(
      () => purchaseWithWallet(998100, randomUUID(), free, "placement", 100, 3),
      /Свободных мест в рекламном блоке нет/,
    );
    await prisma.paidServiceSettings.update({ where: { id: 1 }, data: { placementSlots: null } });

    await assert.rejects(() => purchaseWithWallet(998100, randomUUID(), 998103, "bump", 50));
    assert.equal(await prisma.walletTransaction.count({ where: { userId: 998100 } }), 3);

    const hiddenInvoice = provider.get(canceledId)!;
    hiddenInvoice.status = 2;
    hiddenInvoice.status_detail = "paid";
    await processWalletTopups();
    await processWalletTopups();
    assert.equal((await prisma.walletTopup.findUniqueOrThrow({ where: { id: canceledId } })).status, "paid");
    assert.equal((await prisma.wallet.findUniqueOrThrow({ where: { userId: 998100 } })).balanceMinor, 25);
    assert.equal(await prisma.walletTransaction.count({ where: { topupId: canceledId } }), 1);
    assert.equal((await notify(hiddenInvoice)).status, 200);
    assert.equal((await prisma.wallet.findUniqueOrThrow({ where: { userId: 998100 } })).balanceMinor, 25);

    const manualId = randomUUID();
    await createWalletTopup(998100, manualId, 100);
    await reconcileWalletTopup(manualId);
    const manual = provider.get(manualId)!;
    manual.status = 3;
    manual.status_detail = "expired";
    manual.expiration_time = Math.floor(Date.now() / 1000) - 60;
    await reconcileWalletTopup(manualId);
    const hash = "ab".repeat(32);
    await assert.rejects(() => creditReviewedWalletTopup(manualId, 998002, "tron", "bad-hash"), /хеш/);
    await assert.rejects(() => creditReviewedWalletTopup(manualId, 998002, "polygon", `0x${hash}`), /сеть/);
    manual.status_detail = "partially_paid";
    await assert.rejects(() => creditReviewedWalletTopup(manualId, 998002, "tron", hash), /отдельного решения/);
    manual.status_detail = "expired";

    let releaseCredit: (() => void) | undefined;
    let startedCredit: (() => void) | undefined;
    const creditStarted = new Promise<void>((resolve) => { startedCredit = resolve; });
    const creditReleased = new Promise<void>((resolve) => { releaseCredit = resolve; });
    onQuery = async (queriedId) => {
      if (queriedId === manualId) {
        startedCredit?.();
        await creditReleased;
      }
    };
    const interruptedCredit = creditReviewedWalletTopup(manualId, 998002, "tron", hash);
    await creditStarted;
    assert.equal((await notify(manual)).status, 200);
    releaseCredit?.();
    await assert.rejects(interruptedCredit, /состояние счёта изменилось/i);
    onQuery = undefined;

    const manualResults = await Promise.allSettled([
      creditReviewedWalletTopup(manualId, 998002, "tron", `0x${hash.toUpperCase()}`),
      creditReviewedWalletTopup(manualId, 998002, "tron", hash),
    ]);
    assert.equal(manualResults.filter((result) => result.status === "fulfilled").length, 1);
    assert.equal(manualResults.filter((result) => result.status === "rejected").length, 1);
    const audit = await prisma.walletTopupManualCredit.findUniqueOrThrow({ where: { topupId: manualId } });
    assert.equal(audit.adminUserId, 998002);
    assert.equal(audit.network, "tron");
    assert.equal(audit.transactionHash, hash);
    assert.equal(audit.gatewayStatusDetail, "expired");
    assert.equal((await prisma.wallet.findUniqueOrThrow({ where: { userId: 998100 } })).balanceMinor, 125);
    assert.equal(await prisma.walletTransaction.count({ where: { topupId: manualId } }), 1);
    assert.equal((await notify(manual)).status, 200);
    assert.equal((await prisma.walletTopup.findUniqueOrThrow({ where: { id: manualId } })).status, "paid");
    manual.status = 2;
    manual.status_detail = "paid";
    assert.equal((await notify(manual)).status, 200);
    assert.equal((await prisma.wallet.findUniqueOrThrow({ where: { userId: 998100 } })).balanceMinor, 125);

    invoice.status = 3;
    invoice.status_detail = "expired";
    await assert.rejects(() => creditReviewedWalletTopup(id, 998002, "tron", "ef".repeat(32)), /уже было зачисление/);

    const duplicateId = randomUUID();
    await createWalletTopup(998001, duplicateId, 100);
    await reconcileWalletTopup(duplicateId);
    const duplicate = provider.get(duplicateId)!;
    duplicate.status = 3;
    duplicate.status_detail = "expired";
    await reconcileWalletTopup(duplicateId);
    await assert.rejects(() => creditReviewedWalletTopup(duplicateId, 998002, "tron", hash.toUpperCase()), /уже использован/);
    assert.equal(await prisma.walletTransaction.count({ where: { topupId: duplicateId } }), 0);

    const raceIds = [randomUUID(), randomUUID()];
    for (const [index, raceId] of raceIds.entries()) {
      await createWalletTopup(index === 0 ? 998100 : 998001, raceId, 100);
      await reconcileWalletTopup(raceId);
      const race = provider.get(raceId)!;
      race.status = 3;
      race.status_detail = "expired";
      await reconcileWalletTopup(raceId);
    }
    const raceHash = "cd".repeat(32);
    const raceResults = await Promise.allSettled(raceIds.map((raceId) =>
      creditReviewedWalletTopup(raceId, 998002, "tron", raceHash),
    ));
    assert.equal(raceResults.filter((result) => result.status === "fulfilled").length, 1);
    assert.equal(raceResults.filter((result) => result.status === "rejected").length, 1);
    const raceFailure = raceResults.find((result) => result.status === "rejected");
    assert.ok(raceFailure && raceFailure.status === "rejected");
    assert.match(String(raceFailure.reason), /уже использован/);
    assert.equal(await prisma.walletTransaction.count({ where: { topupId: { in: raceIds } } }), 1);
    assert.equal(await prisma.walletTopupManualCredit.count({ where: { topupId: { in: raceIds } } }), 1);

    const evmIds = [randomUUID(), randomUUID()];
    for (const evmId of evmIds) {
      await createWalletTopup(998100, evmId, 100);
      await reconcileWalletTopup(evmId);
      const evmOrder = provider.get(evmId)!;
      evmOrder.network = "ethereum";
      evmOrder.status = 3;
      evmOrder.status_detail = "expired";
      await reconcileWalletTopup(evmId);
    }
    const evmHash = `0x${"ab".repeat(32)}`;
    await creditReviewedWalletTopup(evmIds[0], 998002, "ethereum", evmHash.toUpperCase());
    await assert.rejects(() => creditReviewedWalletTopup(evmIds[1], 998002, "ethereum", evmHash), /уже использован/);

    const solanaIds = [randomUUID(), randomUUID()];
    for (const solanaId of solanaIds) {
      await createWalletTopup(998100, solanaId, 100);
      await reconcileWalletTopup(solanaId);
      const solanaOrder = provider.get(solanaId)!;
      solanaOrder.network = "solana";
      solanaOrder.status = 3;
      solanaOrder.status_detail = "expired";
      await reconcileWalletTopup(solanaId);
    }
    await assert.rejects(() => creditReviewedWalletTopup(solanaIds[0], 998002, "solana", "z".repeat(88)), /хеш/);
    await creditReviewedWalletTopup(solanaIds[0], 998002, "solana", "A".repeat(87));
    await creditReviewedWalletTopup(solanaIds[1], 998002, "solana", "a".repeat(87));
    assert.equal(await prisma.walletTopupManualCredit.count({ where: { topupId: { in: solanaIds } } }), 2);
    await assert.rejects(() => prisma.user.delete({ where: { id: 998100 } }));
  } finally {
    globalThis.fetch = realFetch;
    await prisma.$disconnect();
  }
});

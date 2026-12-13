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
  const { createWalletTopup, reconcileWalletTopup, hideWalletTopup, processWalletTopups, purchaseWithWallet } = await import("../src/lib/test-wallet");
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
  globalThis.fetch = async (input, init) => {
    const url = new URL(String(input));
    assert.equal(url.origin, "https://pay-test.leadsbuysell.ru");
    if (url.pathname.endsWith("/query")) {
      const order = provider.get(url.searchParams.get("order_id") ?? "");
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
      where: { id: 1 }, create: { id: 1, currency: "USD", placementPriceMinor: 100, bumpPriceMinor: 50, placementSlots: null, walletTopupsEnabled: true },
      update: { currency: "USD", placementPriceMinor: 100, bumpPriceMinor: 50, placementSlots: null, walletTopupsEnabled: true },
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
    await assert.rejects(() => purchaseWithWallet(998100, randomUUID(), 998101, "placement", 101));
    const placements = await Promise.allSettled([
      purchaseWithWallet(998100, randomUUID(), 998101, "placement", 100),
      purchaseWithWallet(998100, randomUUID(), 998102, "placement", 100),
    ]);
    assert.equal(placements.filter((result) => result.status === "fulfilled").length, 1);
    assert.equal((await prisma.wallet.findUniqueOrThrow({ where: { userId: 998100 } })).balanceMinor, 0);

    // A full advertising block rejects new purchases before any money is taken.
    const placed = await prisma.listing.findFirstOrThrow({
      where: { userId: 998100, paidPlacementUntil: { not: null } },
      select: { id: true },
    });
    const free = placed.id === 998101 ? 998102 : 998101;
    await prisma.paidServiceSettings.update({ where: { id: 1 }, data: { placementSlots: 1 } });
    await assert.rejects(
      () => purchaseWithWallet(998100, randomUUID(), free, "placement", 100),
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
    await assert.rejects(() => prisma.user.delete({ where: { id: 998100 } }));
  } finally {
    globalThis.fetch = realFetch;
    await prisma.$disconnect();
  }
});

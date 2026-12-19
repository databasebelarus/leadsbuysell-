import assert from "node:assert/strict";
import { test } from "node:test";

const databaseUrl = process.env.PAID_SERVICES_TEST_DATABASE_URL;

test("test GMPay orders are reconciled and paid notifications are applied once", { skip: !databaseUrl }, async () => {
  assert.ok(databaseUrl);
  const database = new URL(databaseUrl);
  assert.equal(database.hostname, "127.0.0.1");
  assert.equal(database.pathname, "/paid_services_integration_test");
  process.env.DATABASE_URL = databaseUrl;
  process.env.GMPAY_TEST_ENABLED = "true";
  process.env.GMPAY_TEST_PID = "100000000001";
  process.env.GMPAY_TEST_SECRET = "test-only-signing-key";

  const { prisma } = await import("../src/lib/prisma");
  const { reservePaidService, reconcilePaidServiceOrder, fulfillQueuedPaidBump } = await import("../src/lib/paid-service-orders");
  const { signGmpay } = await import("../src/lib/gmpay-signature");
  const { POST: webhook } = await import("../src/app/gmpay-test-webhook/route");
  const realFetch = globalThis.fetch;
  type ProviderOrder = {
    trade_id: string; order_id: string; amount: string; currency: string;
    actual_amount: string; receive_address: string; token: string; network: string;
    status: 1 | 2 | 3; expiration_time: number; payment_url: string;
  };
  const provider = new Map<string, ProviderOrder>();
  let trade = 1;
  let failRequest = false;
  globalThis.fetch = async (input, init) => {
    if (failRequest) throw new Error("simulated network error");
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
      expiration_time: Math.floor(Date.now() / 1000) + 3600,
      payment_url: `https://pay-test.leadsbuysell.ru/pay/${body.order_id}`,
    };
    provider.set(order.order_id, order);
    return Response.json({ status_code: 200, data: order });
  };

  function notify(order: ProviderOrder, changes: Record<string, string | number> = {}) {
    const payload = {
      pid: "100000000001", trade_id: order.trade_id, order_id: order.order_id,
      amount: order.amount.replace(/\.00$/, ""), actual_amount: order.actual_amount,
      receive_address: order.receive_address, token: order.token,
      block_transaction_id: "test-transaction", status: order.status, ...changes,
    };
    const signature = signGmpay(payload, "test-only-signing-key");
    return webhook(new Request("http://localhost/gmpay-test-webhook", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...payload, signature }),
    }));
  }

  try {
    await prisma.paidServiceSettings.update({ where: { id: 1 }, data: { placementDurationDays: 7 } });
    await assert.rejects(() => reservePaidService(998002, 998005, "bump", "USD", 50));
    await assert.rejects(() => reservePaidService(998001, 998005, "bump", "USD", 51));
    const first = await reservePaidService(998001, 998001, "placement", "USD", 100);
    assert.equal(first.placementDurationDays, 7);
    await prisma.paidServiceSettings.update({ where: { id: 1 }, data: { placementDurationDays: 3 } });
    const duplicate = await reservePaidService(998001, 998001, "placement", "USD", 100);
    assert.equal(first.id, duplicate.id);
    const invoice = await reconcilePaidServiceOrder(first.id);
    assert.equal(invoice.status, "pending");
    assert.equal(await prisma.paidServiceReservation.count({ where: { listingId: 998001 } }), 1);
    await assert.rejects(() => prisma.listing.delete({ where: { id: 998001 } }));
    const placement = provider.get(first.id);
    assert.ok(placement);
    placement.status = 2;
    assert.equal((await notify(placement, { actual_amount: "2.00" })).status, 400);
    assert.equal((await prisma.paidServiceOrder.findUniqueOrThrow({ where: { id: first.id } })).status, "pending");
    const delivery = await Promise.all([notify(placement), notify(placement)]);
    assert.deepEqual(delivery.map((response) => response.status), [200, 200]);
    const paid = await prisma.paidServiceOrder.findUniqueOrThrow({ where: { id: first.id } });
    const placed = await prisma.listing.findUniqueOrThrow({ where: { id: 998001 } });
    assert.equal(paid.status, "paid");
    assert.ok(paid.fulfilledAt);
    assert.ok(placed.paidPlacementUntil);
    assert.ok(placed.paidPlacementUntil.getTime() >= Date.now() + 7 * 86400_000 - 5000);
    assert.ok(placed.paidPlacementUntil.getTime() <= Date.now() + 7 * 86400_000);
    assert.ok(
      placed.lastRefreshedAt.getTime() >= Date.now() - 5000,
      "paid placement must refresh the listing lifetime",
    );
    assert.equal(await prisma.paidServiceReservation.count({ where: { listingId: 998001 } }), 0);
    await assert.rejects(() => reservePaidService(998001, 998001, "placement", "USD", 100));
    assert.equal((await notify(placement)).status, 200);
    assert.equal((await prisma.listing.findUniqueOrThrow({ where: { id: 998001 } })).paidPlacementUntil?.getTime(), placed.paidPlacementUntil.getTime());
    assert.equal((await notify(placement, { status: 1 })).status, 200);
    assert.equal((await prisma.paidServiceOrder.findUniqueOrThrow({ where: { id: first.id } })).status, "paid");
    const forged = await webhook(new Request("http://localhost/gmpay-test-webhook", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({
        pid: "100000000001", trade_id: placement.trade_id, order_id: placement.order_id,
        amount: "1", actual_amount: "1", receive_address: "test-address", token: "USDT",
        status: 2, signature: "0".repeat(64),
      }),
    }));
    assert.equal(forged.status, 401);

    const before = await prisma.listing.findUniqueOrThrow({ where: { id: 998002 } });
    const bump = await reservePaidService(998001, 998002, "bump", "USD", 50);
    await reconcilePaidServiceOrder(bump.id);
    const bumpProvider = provider.get(bump.id);
    assert.ok(bumpProvider);
    bumpProvider.status = 2;
    assert.equal((await notify(bumpProvider)).status, 200);
    const bumped = await prisma.listing.findUniqueOrThrow({ where: { id: 998002 } });
    assert.ok(bumped.bumpedAt && bumped.bumpedAt.getTime() > (before.bumpedAt?.getTime() ?? 0));
    assert.ok(bumped.sortAt.getTime() >= before.sortAt.getTime());

    const queued = await reservePaidService(998001, 998003, "bump", "USD", 50);
    await reconcilePaidServiceOrder(queued.id);
    await prisma.listing.update({ where: { id: 998003 }, data: { isPaused: true } });
    const queuedProvider = provider.get(queued.id);
    assert.ok(queuedProvider);
    queuedProvider.status = 2;
    assert.equal((await notify(queuedProvider)).status, 200);
    assert.equal((await prisma.paidServiceOrder.findUniqueOrThrow({ where: { id: queued.id } })).fulfilledAt, null);
    await prisma.listing.update({ where: { id: 998003 }, data: { isPaused: false } });
    await fulfillQueuedPaidBump(queued.id);
    assert.ok((await prisma.paidServiceOrder.findUniqueOrThrow({ where: { id: queued.id } })).fulfilledAt);

    const retry = await reservePaidService(998001, 998004, "bump", "USD", 50);
    failRequest = true;
    await assert.rejects(() => reconcilePaidServiceOrder(retry.id));
    assert.equal((await prisma.paidServiceOrder.findUniqueOrThrow({ where: { id: retry.id } })).status, "creating");
    assert.equal(await prisma.paidServiceReservation.count({ where: { listingId: 998004 } }), 1);
    failRequest = false;
    await reconcilePaidServiceOrder(retry.id);
    const retryProvider = provider.get(retry.id);
    assert.ok(retryProvider);
    retryProvider.status = 3;
    await reconcilePaidServiceOrder(retry.id);
    assert.equal((await prisma.paidServiceOrder.findUniqueOrThrow({ where: { id: retry.id } })).status, "closed");
    assert.equal(await prisma.paidServiceReservation.count({ where: { listingId: 998004 } }), 0);
  } finally {
    globalThis.fetch = realFetch;
    await prisma.$disconnect();
  }
});

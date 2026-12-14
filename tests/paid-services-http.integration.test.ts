import assert from "node:assert/strict";
import { test } from "node:test";
import { SignJWT } from "jose";
import { randomUUID } from "node:crypto";

const databaseUrl = process.env.PAID_SERVICES_TEST_DATABASE_URL;
const baseUrl = process.env.PAID_SERVICES_TEST_BASE_URL;

test("paid service settings and listing transitions enforce authorization", {
  skip: !databaseUrl || !baseUrl || !process.env.JWT_SECRET,
}, async () => {
  assert.ok(databaseUrl && baseUrl && process.env.JWT_SECRET);
  assert.equal(new URL(databaseUrl).pathname, "/paid_services_integration_test");
  assert.equal(new URL(databaseUrl).hostname, "127.0.0.1");
  assert.equal(new URL(baseUrl).hostname, "127.0.0.1");
  process.env.DATABASE_URL = databaseUrl;
  const { prisma } = await import("../src/lib/prisma");
  const token = async (id: number, email: string, role: string) => new SignJWT({
    sub: String(id), email, role, name: "test",
  }).setProtectedHeader({ alg: "HS256" }).setExpirationTime("5m")
    .sign(new TextEncoder().encode(process.env.JWT_SECRET));
  const admin = `lbs_token=${await token(998002, "paid-services-admin@example.invalid", "admin")}`;
  const user = `lbs_token=${await token(998001, "paid-services-test@example.invalid", "user")}`;
  const request = (path: string, cookie?: string, method = "GET", body?: unknown) => fetch(
    new URL(path, baseUrl),
    {
      method,
      headers: { ...(cookie ? { cookie } : {}), ...(body ? { "content-type": "application/json" } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    },
  );
  try {
    const home = await (await request("/")).text();
    for (let index = 0; index < 8; index++) {
      assert.ok(home.includes(`Paid block test ${index}`));
    }
    assert.equal((await request("/api/admin/paid-services")).status, 401);
    assert.equal((await request("/api/admin/paid-services", user)).status, 403);
    assert.equal((await request("/api/admin/paid-services", admin)).status, 200);
    assert.equal((await request("/api/admin/paid-services", admin, "PUT", {
      currency: "USDT", placementPrice: "1.00", bumpPrice: "0.5", placementSlots: "6", placementDurationDays: "7", walletTopupsEnabled: true,
    })).status, 400);
    assert.equal((await request("/api/admin/paid-services", admin, "PUT", {
      currency: "EUR", placementPrice: "2.50", bumpPrice: "0.50", placementSlots: "6", placementDurationDays: "7", walletTopupsEnabled: true,
    })).status, 400);
    assert.equal((await request("/api/admin/paid-services", admin, "PUT", {
      currency: "USD", placementPrice: "2.50", bumpPrice: "0.50", placementSlots: "0", placementDurationDays: "7", walletTopupsEnabled: true,
    })).status, 400);
    assert.equal((await request("/api/admin/paid-services", admin, "PUT", {
      currency: "USD", placementPrice: "2.50", bumpPrice: "0.50", placementSlots: "101", placementDurationDays: "7", walletTopupsEnabled: true,
    })).status, 400);
    assert.equal((await request("/api/admin/paid-services", admin, "PUT", {
      currency: "USD", placementPrice: "2.50", bumpPrice: "0.50", placementSlots: "6", placementDurationDays: "366", walletTopupsEnabled: true,
    })).status, 400);
    assert.equal((await request("/api/admin/paid-services", admin, "PUT", {
      currency: "USD", placementPrice: "2.50", bumpPrice: "0.50", placementSlots: "6", placementDurationDays: "7", walletTopupsEnabled: true,
    })).status, 200);
    const saved = await (await request("/api/admin/paid-services", admin)).json();
    assert.equal(saved.currency, "USD");
    assert.equal(saved.placementPrice, "2.50");
    assert.equal(saved.placementSlots, "6");
    assert.equal(saved.placementDurationDays, "7");
    assert.equal((await (await request("/api/paid-services", user)).json()).placementDurationDays, 7);
    const expectedSlots = await prisma.listing.count({
      where: {
        OR: [
          { isPaidPlacement: true },
          { paidPlacementUntil: { gt: new Date() }, paidPlacementPausedAt: null },
          { paidPlacementUntil: { not: null }, paidPlacementPausedAt: { not: null } },
          { paidServiceReservations: { some: { service: "placement" } } },
        ],
      },
    });
    assert.equal(saved.usedSlots, expectedSlots);
    assert.equal((await request("/api/admin/paid-services", admin, "PUT", {
      currency: "USD", placementPrice: "2.50", bumpPrice: "0.50", placementSlots: "", placementDurationDays: "7", walletTopupsEnabled: true,
    })).status, 200);
    assert.equal((await (await request("/api/admin/paid-services", admin)).json()).placementSlots, "");
    assert.equal((await request("/api/wallet")).status, 401);
    assert.equal((await request("/api/wallet", user)).status, 200);
    assert.equal((await request("/api/wallet", user, "POST", { id: randomUUID(), amountMinor: 0 })).status, 400);
    assert.equal((await request("/api/paid-services", user, "POST", {
      id: randomUUID(), listingId: 998001, service: "bump", currency: "EUR", amountMinor: 50,
    })).status, 400);
    assert.equal((await request("/api/paid-services", user, "POST", {
      id: randomUUID(), listingId: 998001, service: "bump", currency: "USD", amountMinor: 50,
    })).status, 402);
    assert.equal((await (await request("/api/wallet", user)).json()).balanceMinor, 0);

    await prisma.wallet.upsert({
      where: { userId: 998001 },
      create: { userId: 998001, balanceMinor: 250 },
      update: { balanceMinor: 250 },
    });
    assert.equal((await request("/api/paid-services", user, "POST", {
      id: randomUUID(), listingId: 998001, service: "placement", currency: "USD", amountMinor: 250, placementDurationDays: 10,
    })).status, 409);
    assert.equal((await (await request("/api/wallet", user)).json()).balanceMinor, 250);
    const purchasedAt = Date.now();
    assert.equal((await request("/api/paid-services", user, "POST", {
      id: randomUUID(), listingId: 998001, service: "placement", currency: "USD", amountMinor: 250, placementDurationDays: 7,
    })).status, 200);
    const purchased = await prisma.listing.findUniqueOrThrow({ where: { id: 998001 } });
    assert.ok(purchased.paidPlacementUntil!.getTime() >= purchasedAt + 7 * 86_400_000);
    assert.ok(purchased.paidPlacementUntil!.getTime() <= Date.now() + 7 * 86_400_000);
    assert.equal((await (await request("/api/wallet", user)).json()).balanceMinor, 0);

    const warning = await request("/api/listings/998001", user, "PATCH", { isPaused: true });
    assert.equal(warning.status, 409);
    const warningData = await warning.json();
    assert.equal(warningData.code, "PLACEMENT_CONFIRMATION_REQUIRED");
    assert.equal(warningData.placement.paidPlacementUntil, purchased.paidPlacementUntil!.toISOString());
    assert.equal((await prisma.listing.findUniqueOrThrow({ where: { id: 998001 } })).isPaused, false);
    const stale = await request("/api/listings/998001", user, "PATCH", {
      isPaused: true,
      cancelPlacementConfirmation: { ...warningData.placement, paidPlacementUntil: new Date(purchasedAt).toISOString() },
    });
    assert.equal(stale.status, 409);
    assert.equal((await stale.json()).code, "PLACEMENT_CONFIRMATION_REQUIRED");
    assert.equal((await prisma.listing.findUniqueOrThrow({ where: { id: 998001 } })).paidPlacementUntil?.getTime(), purchased.paidPlacementUntil?.getTime());
    assert.equal((await request("/api/listings/998001", user, "PATCH", {
      isPaused: true, cancelPlacementConfirmation: warningData.placement,
    })).status, 200);
    const paused = await prisma.listing.findUniqueOrThrow({ where: { id: 998001 } });
    assert.equal(paused.isPaused, true);
    assert.equal(paused.paidPlacementUntil, null);
    assert.equal(paused.paidPlacementPausedAt, null);
    assert.equal((await request("/api/listings/998001", user, "PATCH", { isPaused: false })).status, 200);
    const resumed = await prisma.listing.findUniqueOrThrow({ where: { id: 998001 } });
    assert.equal(resumed.paidPlacementUntil, null);
    assert.equal(resumed.paidPlacementPausedAt, null);

    await prisma.wallet.update({ where: { userId: 998001 }, data: { balanceMinor: 250 } });
    assert.equal((await request("/api/paid-services", user, "POST", {
      id: randomUUID(), listingId: 998001, service: "placement", currency: "USD", amountMinor: 250, placementDurationDays: 7,
    })).status, 200);
    assert.equal((await request("/api/admin/listings/998001", admin, "PATCH", {
      status: "rejected", rejectionReason: "test",
    })).status, 200);
    assert.ok((await prisma.listing.findUniqueOrThrow({ where: { id: 998001 } })).paidPlacementPausedAt);
    assert.equal((await request("/api/admin/listings/998001", admin, "PATCH", { status: "approved" })).status, 200);
    assert.equal((await prisma.listing.findUniqueOrThrow({ where: { id: 998001 } })).paidPlacementPausedAt, null);

    const manualWarning = await request("/api/listings/998010", user, "PATCH", { isPaused: true });
    assert.equal(manualWarning.status, 409);
    const manualData = await manualWarning.json();
    assert.equal(manualData.placement.isPaidPlacement, true);
    assert.equal((await request("/api/listings/998010", user, "PATCH", {
      isPaused: true, cancelPlacementConfirmation: manualData.placement,
    })).status, 200);
    assert.equal((await request("/api/listings/998010", user, "PATCH", { isPaused: false })).status, 200);
    assert.equal((await prisma.listing.findUniqueOrThrow({ where: { id: 998010 } })).isPaidPlacement, false);
    assert.equal((await request("/api/listings/998004", user, "PATCH", { isPaused: true })).status, 200);
    assert.equal((await request("/api/listings/998004", user, "PATCH", { isPaused: false })).status, 200);

    const previousPause = new Date(Date.now() - 2 * 86_400_000);
    await prisma.listing.update({
      where: { id: 998005 },
      data: { isPaused: true, paidPlacementPausedAt: previousPause, paidPlacementUntil: new Date(previousPause.getTime() + 5 * 86_400_000) },
    });
    assert.equal((await request("/api/listings/998005", user, "PATCH", { isPaused: true })).status, 200);
    assert.equal((await request("/api/listings/998005", user, "PATCH", { isPaused: false })).status, 200);
    const previouslyPaused = await prisma.listing.findUniqueOrThrow({ where: { id: 998005 } });
    assert.equal(previouslyPaused.paidPlacementPausedAt, null);
    assert.ok(previouslyPaused.paidPlacementUntil!.getTime() >= Date.now() + 5 * 86_400_000 - 1000);

    const orderId = "05259ff4-4b4d-40c3-93be-f61269777113";
    await prisma.paidServiceOrder.create({
      data: { id: orderId, userId: 998001, listingId: 998005, service: "bump", currency: "USD", amountMinor: 50 },
    });
    await prisma.paidServiceReservation.create({ data: { listingId: 998005, service: "bump", orderId } });
    assert.equal((await request("/api/listings/998005", user, "DELETE")).status, 409);
    assert.equal((await request("/api/admin/listings/998005", admin, "DELETE")).status, 409);
    assert.equal((await request("/api/admin/users/998001", admin, "DELETE")).status, 409);
  } finally {
    await prisma.$disconnect();
  }
});

test("wallet hides pending invoices but shows hidden invoices requiring review", {
  skip: !databaseUrl || !baseUrl || !process.env.JWT_SECRET,
}, async () => {
  assert.ok(databaseUrl && baseUrl && process.env.JWT_SECRET);
  assert.equal(new URL(databaseUrl).pathname, "/paid_services_integration_test");
  assert.equal(new URL(databaseUrl).hostname, "127.0.0.1");
  assert.equal(new URL(baseUrl).hostname, "127.0.0.1");
  process.env.DATABASE_URL = databaseUrl;
  const { prisma } = await import("../src/lib/prisma");
  const token = await new SignJWT({
    sub: "998001", email: "paid-services-test@example.invalid", role: "user", name: "test",
  }).setProtectedHeader({ alg: "HS256" }).setExpirationTime("5m")
    .sign(new TextEncoder().encode(process.env.JWT_SECRET));
  const headers = { cookie: `lbs_token=${token}` };
  const id = randomUUID();
  try {
    await prisma.wallet.upsert({ where: { userId: 998001 }, create: { userId: 998001 }, update: {} });
    const expiresAt = new Date("2030-01-01T00:15:00.000Z");
    await prisma.walletTopup.create({ data: { id, userId: 998001, amountMinor: 100, status: "pending", expiresAt } });
    const load = () => fetch(new URL("/api/wallet", baseUrl), { headers }).then((response) => response.json());
    let wallet = await load();
    assert.equal(wallet.topups.find((topup: { id: string }) => topup.id === id)?.expiresAt, expiresAt.toISOString());
    const hide = await fetch(new URL(`/api/wallet/${id}`, baseUrl), { method: "DELETE", headers });
    assert.equal(hide.status, 200);
    wallet = await load();
    assert.equal(wallet.topups.some((topup: { id: string }) => topup.id === id), false);
    await prisma.walletTopup.update({ where: { id }, data: { status: "review" } });
    wallet = await load();
    assert.equal(wallet.topups.some((topup: { id: string }) => topup.id === id), true);
    const closeUrl = new URL(`/api/admin/wallet-topups/${id}/close`, baseUrl);
    assert.equal((await fetch(closeUrl, { method: "POST" })).status, 401);
    assert.equal((await fetch(closeUrl, { method: "POST", headers })).status, 403);
    const adminToken = await new SignJWT({
      sub: "998002", email: "paid-services-admin@example.invalid", role: "admin", name: "test",
    }).setProtectedHeader({ alg: "HS256" }).setExpirationTime("5m")
      .sign(new TextEncoder().encode(process.env.JWT_SECRET));
    const adminHeaders = { cookie: `lbs_token=${adminToken}`, "content-type": "application/json" };
    assert.equal((await fetch(closeUrl, { method: "POST", headers: adminHeaders, body: JSON.stringify({ confirmed: false }) })).status, 400);
    const creditUrl = new URL(`/api/admin/wallet-topups/${id}/credit`, baseUrl);
    assert.equal((await fetch(creditUrl, { method: "POST" })).status, 401);
    assert.equal((await fetch(creditUrl, { method: "POST", headers })).status, 403);
    assert.equal((await fetch(creditUrl, {
      method: "POST", headers: adminHeaders,
      body: JSON.stringify({ network: "tron", transactionHash: "ab".repeat(32), confirmedFullPayment: true, confirmedHistoryChecked: false }),
    })).status, 400);
    assert.equal((await prisma.walletTopup.findUniqueOrThrow({ where: { id } })).status, "review");
  } finally {
    await prisma.$disconnect();
  }
});

test("admin closes a verified expired invoice through HTTP", {
  skip: !databaseUrl || !baseUrl || !process.env.JWT_SECRET || !process.env.PAID_SERVICES_TEST_GATEWAY_URL,
}, async () => {
  assert.ok(databaseUrl && baseUrl && process.env.JWT_SECRET && process.env.PAID_SERVICES_TEST_GATEWAY_URL);
  assert.equal(new URL(databaseUrl).pathname, "/paid_services_integration_test");
  assert.equal(new URL(databaseUrl).hostname, "127.0.0.1");
  assert.equal(new URL(baseUrl).hostname, "127.0.0.1");
  assert.equal(new URL(process.env.PAID_SERVICES_TEST_GATEWAY_URL).hostname, "127.0.0.1");
  process.env.DATABASE_URL = databaseUrl;
  const { prisma } = await import("../src/lib/prisma");
  const token = await new SignJWT({
    sub: "998002", email: "paid-services-admin@example.invalid", role: "admin", name: "test",
  }).setProtectedHeader({ alg: "HS256" }).setExpirationTime("5m")
    .sign(new TextEncoder().encode(process.env.JWT_SECRET));
  const id = randomUUID();
  try {
    await prisma.wallet.upsert({ where: { userId: 998001 }, create: { userId: 998001 }, update: {} });
    await prisma.walletTopup.create({
      data: {
        id, userId: 998001, amountMinor: 100, status: "review", tradeId: "00000000000000000099",
        actualAmount: "1.00", receiveAddress: "test-address",
        paymentUrl: `${process.env.PAID_SERVICES_TEST_GATEWAY_URL}/pay/test`,
        expiresAt: new Date(Date.now() - 60_000),
      },
    });
    const response = await fetch(new URL(`/api/admin/wallet-topups/${id}/close`, baseUrl), {
      method: "POST",
      headers: { cookie: `lbs_token=${token}`, "content-type": "application/json" },
      body: JSON.stringify({ confirmed: true }),
    });
    assert.equal(response.status, 200);
    const order = await prisma.walletTopup.findUniqueOrThrow({ where: { id } });
    assert.equal(order.status, "closed");
    const closure = await prisma.walletTopupReviewClosure.findFirstOrThrow({ where: { topupId: id } });
    assert.equal(closure.adminUserId, 998002);
  } finally {
    await prisma.$disconnect();
  }
});

test("admin manually credits a verified invoice through HTTP", {
  skip: !databaseUrl || !baseUrl || !process.env.JWT_SECRET || !process.env.PAID_SERVICES_TEST_GATEWAY_URL,
}, async () => {
  assert.ok(databaseUrl && baseUrl && process.env.JWT_SECRET && process.env.PAID_SERVICES_TEST_GATEWAY_URL);
  assert.equal(new URL(databaseUrl).pathname, "/paid_services_integration_test");
  assert.equal(new URL(databaseUrl).hostname, "127.0.0.1");
  assert.equal(new URL(baseUrl).hostname, "127.0.0.1");
  assert.equal(new URL(process.env.PAID_SERVICES_TEST_GATEWAY_URL).hostname, "127.0.0.1");
  process.env.DATABASE_URL = databaseUrl;
  const { prisma } = await import("../src/lib/prisma");
  const token = await new SignJWT({
    sub: "998002", email: "paid-services-admin@example.invalid", role: "admin", name: "test",
  }).setProtectedHeader({ alg: "HS256" }).setExpirationTime("5m")
    .sign(new TextEncoder().encode(process.env.JWT_SECRET));
  const id = randomUUID();
  try {
    await prisma.wallet.upsert({ where: { userId: 998001 }, create: { userId: 998001 }, update: {} });
    const before = await prisma.wallet.findUniqueOrThrow({ where: { userId: 998001 } });
    await prisma.walletTopup.create({
      data: {
        id, userId: 998001, amountMinor: 100, status: "review", tradeId: "00000000000000000099",
        actualAmount: "1.00", receiveAddress: "test-address",
        paymentUrl: `${process.env.PAID_SERVICES_TEST_GATEWAY_URL}/pay/test`,
        expiresAt: new Date(Date.now() - 60_000),
      },
    });
    const url = new URL(`/api/admin/wallet-topups/${id}/credit`, baseUrl);
    const send = () => fetch(url, {
      method: "POST",
      headers: { cookie: `lbs_token=${token}`, "content-type": "application/json" },
      body: JSON.stringify({
        network: "tron", transactionHash: "ab".repeat(32),
        confirmedFullPayment: true, confirmedHistoryChecked: true,
      }),
    });
    assert.equal((await send()).status, 200);
    assert.equal((await send()).status, 409);
    assert.equal((await prisma.wallet.findUniqueOrThrow({ where: { userId: 998001 } })).balanceMinor, before.balanceMinor + 100);
    assert.equal(await prisma.walletTransaction.count({ where: { topupId: id } }), 1);
    const audit = await prisma.walletTopupManualCredit.findUniqueOrThrow({ where: { topupId: id } });
    assert.equal(audit.adminUserId, 998002);
  } finally {
    await prisma.$disconnect();
  }
});

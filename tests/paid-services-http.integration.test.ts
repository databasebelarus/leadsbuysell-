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
      currency: "USDT", placementPrice: "1.00", bumpPrice: "0.5", placementSlots: "6",
    })).status, 400);
    assert.equal((await request("/api/admin/paid-services", admin, "PUT", {
      currency: "EUR", placementPrice: "2.50", bumpPrice: "0.50", placementSlots: "6",
    })).status, 400);
    assert.equal((await request("/api/admin/paid-services", admin, "PUT", {
      currency: "USD", placementPrice: "2.50", bumpPrice: "0.50", placementSlots: "0",
    })).status, 400);
    assert.equal((await request("/api/admin/paid-services", admin, "PUT", {
      currency: "USD", placementPrice: "2.50", bumpPrice: "0.50", placementSlots: "101",
    })).status, 400);
    assert.equal((await request("/api/admin/paid-services", admin, "PUT", {
      currency: "USD", placementPrice: "2.50", bumpPrice: "0.50", placementSlots: "6",
    })).status, 200);
    const saved = await (await request("/api/admin/paid-services", admin)).json();
    assert.equal(saved.currency, "USD");
    assert.equal(saved.placementPrice, "2.50");
    assert.equal(saved.placementSlots, "6");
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
      currency: "USD", placementPrice: "2.50", bumpPrice: "0.50", placementSlots: "",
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

    const start = new Date();
    await prisma.listing.update({
      where: { id: 998001 },
      data: { paidPlacementUntil: new Date(start.getTime() + 10 * 86_400_000), paidPlacementPausedAt: null },
    });
    assert.equal((await request("/api/listings/998001", user, "PATCH", { isPaused: true })).status, 200);
    const paused = await prisma.listing.findUniqueOrThrow({ where: { id: 998001 } });
    assert.ok(paused.paidPlacementPausedAt);
    assert.equal((await request("/api/listings/998001", user, "PATCH", { isPaused: false })).status, 200);
    const resumed = await prisma.listing.findUniqueOrThrow({ where: { id: 998001 } });
    assert.equal(resumed.paidPlacementPausedAt, null);
    assert.ok(resumed.paidPlacementUntil!.getTime() >= paused.paidPlacementUntil!.getTime());
    assert.equal((await request("/api/admin/listings/998001", admin, "PATCH", {
      status: "rejected", rejectionReason: "test",
    })).status, 200);
    assert.ok((await prisma.listing.findUniqueOrThrow({ where: { id: 998001 } })).paidPlacementPausedAt);
    assert.equal((await request("/api/admin/listings/998001", admin, "PATCH", { status: "approved" })).status, 200);
    assert.equal((await prisma.listing.findUniqueOrThrow({ where: { id: 998001 } })).paidPlacementPausedAt, null);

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

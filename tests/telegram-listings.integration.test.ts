import assert from "node:assert/strict";
import { test } from "node:test";

const databaseUrl = process.env.TELEGRAM_TEST_DATABASE_URL;
const baseUrl = process.env.TELEGRAM_TEST_BASE_URL;

test("Telegram queue publishes eligible listings once and handles delivery errors", { skip: !databaseUrl }, async () => {
  assert.ok(databaseUrl);
  const url = new URL(databaseUrl);
  assert.equal(url.hostname, "127.0.0.1");
  assert.equal(url.pathname, "/telegram_integration_test");
  process.env.DATABASE_URL = databaseUrl;

  const { prisma } = await import("../src/lib/prisma");
  const { processTelegramListings } = await import("../src/lib/telegram-listings");
  const config = { token: "test-token", chatId: "@test_channel" };
  const originalFetch = globalThis.fetch;
  const messages: string[] = [];
  let response: "success" | "limited" | "network" | "forbidden" = "success";

  globalThis.fetch = async (_url, init) => {
    messages.push(JSON.parse(String(init?.body)).text);
    if (response === "network") throw new Error("simulated network error");
    if (response === "limited") {
      return Response.json({ ok: false, error_code: 429, parameters: { retry_after: 60 } }, { status: 429 });
    }
    if (response === "forbidden") return Response.json({ ok: false, error_code: 403 }, { status: 403 });
    return Response.json({ ok: true, result: { message_id: messages.length } });
  };

  try {
    assert.equal(await prisma.listing.count(), 6);
    assert.equal(await prisma.telegramListingPost.count(), 0);

    await prisma.telegramPublishingSettings.update({ where: { id: 1 }, data: { enabled: false } });
    await processTelegramListings(config);
    assert.equal(messages.length, 0);
    assert.equal(await prisma.telegramListingPost.count(), 0);
    await prisma.telegramPublishingSettings.update({ where: { id: 1 }, data: { enabled: true } });
    await processTelegramListings(config);
    assert.equal(messages.length, 1);
    assert.ok(messages[0].includes("Existing active"));
    assert.ok(!messages[0].includes("Private description"));
    assert.equal((await prisma.telegramListingPost.findUniqueOrThrow({ where: { listingId: 999001 } })).status, "sent");

    await prisma.listing.update({ where: { id: 999001 }, data: { title: "Edited", bumpedAt: new Date(), status: "rejected" } });
    await prisma.listing.update({ where: { id: 999001 }, data: { status: "approved" } });
    await processTelegramListings(config);
    assert.equal(messages.length, 1);
    assert.equal(await prisma.telegramListingPost.count(), 1);

    await prisma.listing.update({ where: { id: 999002 }, data: { isPaused: false } });
    await processTelegramListings(config);
    assert.equal(messages.length, 2);
    assert.ok(messages[1].includes("Paused"));

    response = "limited";
    await prisma.listing.update({ where: { id: 999003 }, data: { status: "approved" } });
    await processTelegramListings(config);
    const limited = await prisma.telegramListingPost.findUniqueOrThrow({ where: { listingId: 999003 } });
    assert.equal(limited.status, "pending");
    assert.equal(limited.errorCode, 429);
    assert.ok(limited.nextAttemptAt.getTime() > Date.now() + 50000);
    await processTelegramListings(config);
    assert.equal(messages.length, 3);

    await prisma.telegramListingPost.update({ where: { listingId: 999003 }, data: { nextAttemptAt: new Date(0) } });
    await prisma.telegramPublishingSettings.update({ where: { id: 1 }, data: { enabled: false } });
    await processTelegramListings(config);
    assert.equal(messages.length, 3);
    assert.equal((await prisma.telegramListingPost.findUniqueOrThrow({ where: { listingId: 999003 } })).status, "pending");
    await prisma.telegramPublishingSettings.update({ where: { id: 1 }, data: { enabled: true } });
    response = "network";
    await processTelegramListings(config);
    assert.equal((await prisma.telegramListingPost.findUniqueOrThrow({ where: { listingId: 999003 } })).status, "uncertain");
    await processTelegramListings(config);
    assert.equal(messages.length, 4);

    response = "forbidden";
    await prisma.listing.update({ where: { id: 999004 }, data: { status: "approved" } });
    await processTelegramListings(config);
    assert.equal((await prisma.telegramListingPost.findUniqueOrThrow({ where: { listingId: 999004 } })).status, "failed");
    await processTelegramListings(config);
    assert.equal(messages.length, 5);

    response = "success";
    await prisma.listing.update({ where: { id: 999005 }, data: { status: "approved" } });
    await Promise.all(Array.from({ length: 5 }, () => processTelegramListings(config)));
    assert.equal(messages.length, 6);
    assert.equal((await prisma.telegramListingPost.findUniqueOrThrow({ where: { listingId: 999005 } })).status, "sent");
  } finally {
    globalThis.fetch = originalFetch;
    await prisma.$disconnect();
  }
});

test("Telegram settings API requires an administrator and persists the switch", { skip: !databaseUrl || !baseUrl }, async () => {
  assert.ok(baseUrl);
  assert.ok(process.env.JWT_SECRET);
  assert.equal(new URL(baseUrl).hostname, "127.0.0.1");
  const { SignJWT } = await import("jose");
  const secret = new TextEncoder().encode(process.env.JWT_SECRET);
  const token = (id: number, email: string, role: string) => new SignJWT({
    sub: String(id), email, name: "Test", role,
  }).setProtectedHeader({ alg: "HS256" }).setExpirationTime("5m").sign(secret);
  const adminCookie = `lbs_token=${await token(999001, "telegram-test@example.invalid", "admin")}`;
  const userCookie = `lbs_token=${await token(999002, "telegram-user@example.invalid", "user")}`;
  const endpoint = new URL("/api/admin/telegram", baseUrl);

  assert.equal((await fetch(endpoint)).status, 401);
  assert.equal((await fetch(endpoint, { headers: { cookie: userCookie } })).status, 403);
  const get = () => fetch(endpoint, { headers: { cookie: adminCookie } });
  const put = (enabled: unknown) => fetch(endpoint, {
    method: "PUT",
    headers: { cookie: adminCookie, "Content-Type": "application/json" },
    body: JSON.stringify({ enabled }),
  });
  const configured = Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHANNEL_ID);
  assert.deepEqual(await (await get()).json(), { enabled: true, configured });
  assert.equal((await put("false")).status, 400);
  assert.equal((await put(false)).status, 200);
  assert.deepEqual(await (await get()).json(), { enabled: false, configured });
  assert.equal((await put(true)).status, 200);
  assert.deepEqual(await (await get()).json(), { enabled: true, configured });
});

test("manual Telegram queueing requires admin and explicit repeat confirmation", {
  skip: !databaseUrl || !baseUrl || !process.env.TELEGRAM_TEST_CONFIGURED,
}, async () => {
  assert.ok(baseUrl);
  assert.ok(process.env.JWT_SECRET);
  assert.equal(new URL(baseUrl).hostname, "127.0.0.1");
  const { prisma } = await import("../src/lib/prisma");
  const { SignJWT } = await import("jose");
  const secret = new TextEncoder().encode(process.env.JWT_SECRET);
  const token = (id: number, role: string) => new SignJWT({
    sub: String(id), email: "test@example.invalid", name: "Test", role,
  }).setProtectedHeader({ alg: "HS256" }).setExpirationTime("5m").sign(secret);
  const adminCookie = `lbs_token=${await token(999001, "admin")}`;
  const userCookie = `lbs_token=${await token(999002, "user")}`;
  const post = (id: string, body: unknown = {}, cookie?: string) => fetch(
    new URL(`/api/admin/listings/${id}/telegram`, baseUrl),
    {
      method: "POST",
      headers: { ...(cookie ? { cookie } : {}), "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
  try {
    assert.equal((await post("999001")).status, 401);
    assert.equal((await post("999001", {}, userCookie)).status, 403);
    assert.equal((await post("invalid", {}, adminCookie)).status, 400);
    assert.equal((await post("999001", { confirmation: true }, adminCookie)).status, 400);

    await prisma.telegramPublishingSettings.update({ where: { id: 1 }, data: { enabled: false } });
    assert.equal((await post("999001", {}, adminCookie)).status, 409);
    await prisma.telegramPublishingSettings.update({ where: { id: 1 }, data: { enabled: true } });
    await prisma.listing.update({ where: { id: 999002 }, data: { isPaused: true } });
    assert.equal((await post("999002", {}, adminCookie)).status, 409);
    assert.equal((await post("999006", {}, adminCookie)).status, 409);
    assert.equal((await post("999999", {}, adminCookie)).status, 404);

    await prisma.listing.update({ where: { id: 999006 }, data: { status: "approved" } });
    const simultaneous = await Promise.all([
      post("999006", {}, adminCookie),
      post("999006", {}, adminCookie),
    ]);
    assert.deepEqual(simultaneous.map((response) => response.status).sort(), [202, 409]);
    assert.equal((await prisma.telegramListingPost.findUniqueOrThrow({ where: { listingId: 999006 } })).status, "pending");

    const alreadySent = await post("999001", {}, adminCookie);
    assert.equal(alreadySent.status, 409);
    const challenge = await alreadySent.json();
    assert.equal(challenge.code, "confirmation_required");
    assert.equal(challenge.confirmation.status, "sent");
    assert.equal((await prisma.telegramListingPost.findUniqueOrThrow({ where: { listingId: 999001 } })).status, "sent");
    assert.equal((await post("999001", { confirmation: challenge.confirmation }, adminCookie)).status, 202);
    assert.equal((await post("999001", { confirmation: challenge.confirmation }, adminCookie)).status, 409);

    const uncertain = await post("999003", {}, adminCookie);
    assert.equal(uncertain.status, 409);
    const uncertainChallenge = await uncertain.json();
    assert.equal(uncertainChallenge.confirmation.status, "uncertain");
    assert.equal((await post("999003", { confirmation: uncertainChallenge.confirmation }, adminCookie)).status, 202);
    assert.equal((await post("999004", {}, adminCookie)).status, 202);
    await prisma.telegramListingPost.update({ where: { listingId: 999005 }, data: { status: "sending" } });
    assert.equal((await post("999005", {}, adminCookie)).status, 409);
    assert.equal((await prisma.telegramListingPost.findUniqueOrThrow({ where: { listingId: 999005 } })).status, "sending");
  } finally {
    await prisma.$disconnect();
  }
});

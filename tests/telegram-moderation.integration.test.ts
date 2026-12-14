import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { SignJWT } from "jose";

const databaseUrl = process.env.TELEGRAM_MODERATION_TEST_DATABASE_URL;
const baseUrl = process.env.TELEGRAM_MODERATION_TEST_BASE_URL;

async function setupDatabase() {
  assert.ok(databaseUrl);
  assert.equal(new URL(databaseUrl).hostname, "127.0.0.1");
  assert.equal(new URL(databaseUrl).pathname, "/telegram_moderation_integration_test");
  process.env.DATABASE_URL = databaseUrl;
  const { prisma } = await import("../src/lib/prisma");
  const key = randomUUID();
  const user = await prisma.user.create({
    data: { name: "Test", email: `${key}@example.invalid`, passwordHash: "test", emailVerifiedAt: new Date() },
  });
  const category = await prisma.category.create({ data: { name: key, slug: key } });
  return { prisma, user, category };
}

test("moderation notifications handle delivery, rate limits and concurrent workers", {
  skip: !databaseUrl || !process.env.TELEGRAM_MODERATION_TEST_WORKER,
}, async () => {
  const { prisma, user, category } = await setupDatabase();
  const { processTelegramModeration, telegramModerationConfig } = await import("../src/lib/telegram-moderation");
  const originalFetch = globalThis.fetch;
  const messages: { chat_id: string; text: string }[] = [];
  let response: "success" | "limited" | "network" | "forbidden" = "success";
  globalThis.fetch = async (_url, init) => {
    messages.push(JSON.parse(String(init?.body)));
    if (response === "network") throw new Error("test network failure");
    if (response === "limited") {
      return Response.json({ ok: false, error_code: 429, parameters: { retry_after: 60 } }, { status: 429 });
    }
    if (response === "forbidden") return Response.json({ ok: false, error_code: 403 }, { status: 403 });
    return Response.json({ ok: true, result: { message_id: messages.length } });
  };
  try {
    process.env.TELEGRAM_BOT_TOKEN = "test-token";
    process.env.TELEGRAM_MODERATION_CHAT_ID = "-100123";
    assert.equal(telegramModerationConfig(), null);
    process.env.TELEGRAM_MODERATION_CHAT_ID = "123456";
    const config = telegramModerationConfig();
    assert.ok(config);
    const listing = await prisma.listing.create({
      data: {
        userId: user.id, categoryId: category.id, type: "sell", title: "Test listing",
        description: "Private description", locations: [], contactPhone: "private phone", status: "pending",
      },
    });
    const enqueue = () => prisma.telegramModerationNotification.create({ data: { listingId: listing.id } });
    const first = await enqueue();
    await prisma.telegramPublishingSettings.update({ where: { id: 1 }, data: { moderationEnabled: false } });
    await processTelegramModeration(config);
    assert.equal(messages.length, 0);
    assert.equal((await prisma.telegramModerationNotification.findUniqueOrThrow({ where: { id: first.id } })).status, "pending");
    await prisma.telegramPublishingSettings.update({ where: { id: 1 }, data: { moderationEnabled: true } });
    await Promise.all(Array.from({ length: 5 }, () => processTelegramModeration(config)));
    assert.equal(messages.length, 1);
    assert.equal(messages[0].chat_id, "123456");
    assert.match(messages[0].text, /Новое объявление на модерации/);
    assert.ok(messages[0].text.includes("https://leadsbuysell.ru/admin"));
    assert.ok(!messages[0].text.includes("Private description"));
    assert.ok(!messages[0].text.includes("private phone"));
    assert.equal((await prisma.telegramModerationNotification.findUniqueOrThrow({ where: { id: first.id } })).status, "sent");

    const limited = await enqueue();
    response = "limited";
    await processTelegramModeration(config);
    const limitedResult = await prisma.telegramModerationNotification.findUniqueOrThrow({ where: { id: limited.id } });
    assert.equal(limitedResult.status, "pending");
    assert.equal(limitedResult.errorCode, 429);
    assert.ok(limitedResult.nextAttemptAt.getTime() > Date.now() + 50000);
    await prisma.telegramModerationNotification.update({ where: { id: limited.id }, data: { nextAttemptAt: new Date(0) } });
    response = "network";
    await processTelegramModeration(config);
    assert.equal((await prisma.telegramModerationNotification.findUniqueOrThrow({ where: { id: limited.id } })).status, "uncertain");
    await processTelegramModeration(config);
    assert.equal(messages.length, 3);

    const forbidden = await prisma.telegramModerationNotification.create({
      data: { listingId: listing.id, resubmitted: true },
    });
    response = "forbidden";
    await processTelegramModeration(config);
    assert.match(messages[3].text, /повторно отправлено/);
    assert.equal((await prisma.telegramModerationNotification.findUniqueOrThrow({ where: { id: forbidden.id } })).status, "failed");
  } finally {
    globalThis.fetch = originalFetch;
    await prisma.$disconnect();
  }
});

test("listing creation and resubmission enqueue personal notifications", {
  skip: !databaseUrl || !baseUrl || !process.env.JWT_SECRET,
}, async () => {
  assert.ok(baseUrl && process.env.JWT_SECRET);
  assert.equal(new URL(baseUrl).hostname, "127.0.0.1");
  const { prisma, user, category } = await setupDatabase();
  const admin = await prisma.user.create({
    data: { name: "Admin", email: `${randomUUID()}@example.invalid`, passwordHash: "test", emailVerifiedAt: new Date(), role: "admin" },
  });

  const tokenFor = (id: number, email: string, role: string) =>
    new SignJWT({ sub: String(id), email, name: "Test", role })
      .setProtectedHeader({ alg: "HS256" }).setExpirationTime("5m")
      .sign(new TextEncoder().encode(process.env.JWT_SECRET));
  const token = await tokenFor(user.id, user.email, "user");
  const adminToken = await tokenFor(admin.id, admin.email, "admin");
  const body = {
    type: "sell", categoryId: category.id, title: "Test listing", description: "A sufficiently long test description",
    locations: ["Россия"], contactPhone: "private phone",
  };
  const request = (path: string, method: string, data = body) => fetch(new URL(path, baseUrl), {
    method, headers: { cookie: `lbs_token=${token}`, "content-type": "application/json" }, body: JSON.stringify(data),
  });
  const settingsRequest = (method: string, cookie?: string, value?: unknown) =>
    fetch(new URL("/api/admin/telegram/moderation", baseUrl), {
      method,
      headers: { ...(cookie ? { cookie: `lbs_token=${cookie}` } : {}), "content-type": "application/json" },
      ...(method === "PUT" ? { body: JSON.stringify({ enabled: value }) } : {}),
    });
  try {
    assert.equal((await settingsRequest("GET")).status, 401);
    assert.equal((await settingsRequest("PUT", token, false)).status, 403);
    assert.equal((await settingsRequest("PUT", adminToken, "false")).status, 400);
    assert.deepEqual(await (await settingsRequest("GET", adminToken)).json(), { enabled: true, configured: true });
    const botEndpoint = new URL("/api/admin/telegram/bot", baseUrl);
    assert.equal((await fetch(botEndpoint)).status, 401);
    assert.equal((await fetch(botEndpoint, { headers: { cookie: `lbs_token=${token}` } })).status, 403);
    const botResponse = await fetch(botEndpoint, { headers: { cookie: `lbs_token=${adminToken}` } });
    assert.equal(botResponse.status, 200);
    assert.match(botResponse.headers.get("cache-control") ?? "", /no-store/);
    assert.deepEqual(await botResponse.json(), { bot: { name: "Test bot", username: "test_bot" } });
    const created = await request("/api/listings", "POST");
    assert.equal(created.status, 201);
    const { listing } = await created.json();
    const entries = () => prisma.telegramModerationNotification.findMany({
      where: { listingId: listing.id }, orderBy: { id: "asc" },
    });
    assert.deepEqual((await entries()).map((entry) => entry.resubmitted), [false]);
    assert.equal((await request(`/api/listings/${listing.id}`, "PUT")).status, 200);
    assert.equal((await entries()).length, 1);
    await prisma.listing.update({ where: { id: listing.id }, data: { status: "rejected" } });
    const results = await Promise.all([
      request(`/api/listings/${listing.id}`, "PUT"), request(`/api/listings/${listing.id}`, "PUT"),
    ]);
    assert.deepEqual(results.map((result) => result.status), [200, 200]);
    assert.deepEqual((await entries()).map((entry) => entry.resubmitted), [false, true]);

    await prisma.telegramModerationNotification.createMany({
      data: [
        { listingId: listing.id, status: "pending", nextAttemptAt: new Date(Date.now() + 60000) },
        { listingId: listing.id, status: "sending" },
      ],
    });
    const channelBefore = await prisma.telegramPublishingSettings.findUniqueOrThrow({ where: { id: 1 } });
    assert.equal((await settingsRequest("PUT", adminToken, false)).status, 200);
    assert.deepEqual(await (await settingsRequest("GET", adminToken)).json(), { enabled: false, configured: true });
    assert.equal((await prisma.telegramPublishingSettings.findUniqueOrThrow({ where: { id: 1 } })).enabled, channelBefore.enabled);
    assert.equal(await prisma.telegramModerationNotification.count({
      where: { status: { in: ["pending", "sending"] } },
    }), 0);

    const disabledCreated = await request("/api/listings", "POST");
    assert.equal(disabledCreated.status, 201);
    const disabledListing = (await disabledCreated.json()).listing;
    await prisma.listing.update({ where: { id: listing.id }, data: { status: "rejected" } });
    assert.equal((await request(`/api/listings/${listing.id}`, "PUT")).status, 200);
    const beforeEnable = await entries();
    assert.equal(await prisma.telegramModerationNotification.count({ where: { listingId: disabledListing.id } }), 0);
    assert.equal((await settingsRequest("PUT", adminToken, true)).status, 200);
    assert.equal((await entries()).length, beforeEnable.length);
    assert.equal(await prisma.telegramModerationNotification.count({ where: { listingId: disabledListing.id } }), 0);
    await prisma.listing.update({ where: { id: listing.id }, data: { status: "rejected" } });
    assert.equal((await request(`/api/listings/${listing.id}`, "PUT")).status, 200);
    assert.equal((await entries()).length, beforeEnable.length + 1);

    const raceCreated = await request("/api/listings", "POST", { ...body, title: "Race listing" });
    assert.equal(raceCreated.status, 201);
    const raceId = (await raceCreated.json()).listing.id;
    let sending = false;
    for (let i = 0; i < 150; i++) {
      const notification = await prisma.telegramModerationNotification.findFirst({ where: { listingId: raceId } });
      if (notification?.status === "sending") {
        sending = true;
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    assert.ok(sending, "The delayed notification was not claimed");
    const simultaneous = await Promise.all([
      settingsRequest("PUT", adminToken, false),
      ...Array.from({ length: 5 }, (_, i) =>
        request("/api/listings", "POST", { ...body, title: `Concurrent listing ${i}` })),
    ]);
    assert.deepEqual(simultaneous.map((response) => response.status).sort(), [200, 201, 201, 201, 201, 201]);
    assert.equal((await settingsRequest("PUT", adminToken, true)).status, 200);
    await new Promise((resolve) => setTimeout(resolve, 2200));
    assert.equal(await prisma.telegramModerationNotification.count({ where: { listingId: raceId } }), 0);
    const concurrentListings = await prisma.listing.findMany({
      where: { userId: user.id, title: { startsWith: "Concurrent listing " } }, select: { id: true },
    });
    assert.equal(concurrentListings.length, 5);
    assert.equal(await prisma.telegramModerationNotification.count({
      where: { listingId: { in: concurrentListings.map(({ id }) => id) }, status: { in: ["pending", "sending"] } },
    }), 0);
  } finally {
    await prisma.$disconnect();
  }
});

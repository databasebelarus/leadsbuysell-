import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { test } from "node:test";
import { SignJWT } from "jose";

const databaseUrl = process.env.CONTACT_REVEAL_TEST_DATABASE_URL;
const baseUrl = process.env.CONTACT_REVEAL_TEST_BASE_URL;
const localBaseUrl = process.env.CONTACT_REVEAL_LOCAL_TEST_BASE_URL;

test("contact disclosure is authenticated, limited and atomic", {
  skip: !databaseUrl || !baseUrl || !process.env.JWT_SECRET,
}, async () => {
  assert.ok(databaseUrl && baseUrl && process.env.JWT_SECRET);
  assert.equal(new URL(databaseUrl).hostname, "127.0.0.1");
  assert.equal(new URL(databaseUrl).pathname, "/contact_reveal_integration_test");
  assert.equal(new URL(baseUrl).hostname, "127.0.0.1");
  process.env.DATABASE_URL = databaseUrl;
  const { prisma } = await import("../src/lib/prisma");
  const secret = process.env.JWT_SECRET;
  const unique = randomUUID();
  const createUser = (role: "user" | "admin") => prisma.user.create({
    data: {
      name: "Contact test",
      email: `${randomUUID()}@example.invalid`,
      passwordHash: "test",
      emailVerifiedAt: new Date(),
      role,
    },
  });

  const token = async (id: number) => `lbs_token=${await new SignJWT({
    sub: String(id), email: "test@example.invalid", name: "test", role: "user",
  }).setProtectedHeader({ alg: "HS256" }).setExpirationTime("5m")
    .sign(new TextEncoder().encode(secret))}`;
  const request = (path: string, cookie?: string, ip?: string, method = "GET") => fetch(
    new URL(path, baseUrl),
    { method, headers: { ...(cookie ? { cookie } : {}), ...(ip ? { "x-real-ip": ip } : {}) } },
  );
  const ipHash = (ip: string) => createHmac("sha256", secret).update("contact-reveal-ip\0").update(ip).digest("hex");
  const reveal = (id: number, cookie?: string, ip?: string) =>
    request(`/api/listings/${id}/contacts`, cookie, ip, "POST");

  try {
    const [owner, viewer, concurrentViewer, ipViewerA, ipViewerB, admin] = await Promise.all([
      createUser("user"), createUser("user"), createUser("user"), createUser("user"), createUser("user"), createUser("admin"),
    ]);
    const [ownerCookie, viewerCookie, concurrentCookie, ipCookieA, ipCookieB, adminCookie] = await Promise.all([
      token(owner.id), token(viewer.id), token(concurrentViewer.id), token(ipViewerA.id), token(ipViewerB.id), token(admin.id),
    ]);
    const category = await prisma.category.create({ data: { name: unique, slug: unique } });
    const marker = `${unique}@example.invalid`;
    await prisma.listing.createMany({
      data: Array.from({ length: 205 }, (_, index) => ({
        userId: owner.id,
        categoryId: category.id,
        type: index === 0 ? "sell" as const : "buy" as const,
        title: `Contact test ${index}`,
        description: "A test description without contact information.",
        locations: ["Россия"],
        contactEmail: marker,
        status: "approved" as const,
      })),
    });
    const listings = await prisma.listing.findMany({
      where: { userId: owner.id }, orderBy: { id: "asc" }, select: { id: true },
    });
    const ids = listings.map((listing) => listing.id);
    assert.equal(ids.length, 205);

    assert.equal((await reveal(ids[0])).status, 401);
    assert.equal((await fetch(new URL(`/api/listings/${ids[0]}/contacts`, baseUrl), {
      method: "POST",
      headers: { cookie: viewerCookie, "x-real-ip": "192.0.2.1", "sec-fetch-site": "cross-site" },
    })).status, 403);
    assert.equal((await reveal(ids[0], viewerCookie)).status, 503);
    assert.equal((await reveal(ids[0], viewerCookie, "not-an-ip")).status, 503);
    const publicDetail = await (await request(`/api/listings/${ids[0]}`)).json();
    const viewerDetail = await (await request(`/api/listings/${ids[0]}`, viewerCookie)).json();
    assert.equal(publicDetail.listing.contactEmail, null);
    assert.equal(viewerDetail.listing.contactEmail, null);
    assert.equal((await (await request(`/api/listings/${ids[0]}`, ownerCookie)).json()).listing.contactEmail, marker);
    assert.equal((await (await request(`/api/listings/${ids[0]}`, adminCookie)).json()).listing.contactEmail, marker);
    const feed = await (await request("/api/listings?limit=50", viewerCookie)).json();
    assert.ok(feed.items.length > 0);
    assert.ok(feed.items.every((item: { contactEmail: string | null }) => item.contactEmail === null));
    const similar = await (await request(`/api/listings/${ids[0]}/similar`, viewerCookie)).json();
    assert.ok(similar.items.length > 0);
    assert.ok(similar.items.every((item: { contactEmail: string | null }) => item.contactEmail === null));
    const html = await (await request(`/listings/${ids[0]}`, viewerCookie)).text();
    assert.ok(!html.includes(marker));
    assert.ok(html.includes("Показать контакты"));

    const first = await reveal(ids[0], viewerCookie, "::ffff:192.0.2.1");
    assert.equal(first.status, 200);
    assert.equal((await first.json()).contacts.email, marker);
    assert.match(first.headers.get("cache-control") ?? "", /no-store/);
    assert.equal((await reveal(ids[0], viewerCookie, "192.0.2.1")).status, 200);
    assert.equal(await prisma.contactReveal.count({ where: { userId: viewer.id } }), 1);
    assert.equal(await prisma.contactRevealIp.count({ where: { ipHash: ipHash("192.0.2.1") } }), 1);

    const now = new Date();
    await prisma.contactReveal.createMany({
      data: ids.slice(1, 50).map((listingId) => ({ userId: viewer.id, listingId, revealedAt: now })),
    });
    assert.equal((await reveal(ids[50], viewerCookie, "192.0.2.1")).status, 429);
    assert.equal((await reveal(ids[0], viewerCookie, "192.0.2.1")).status, 200);
    await prisma.contactReveal.update({
      where: { userId_listingId: { userId: viewer.id, listingId: ids[1] } },
      data: { revealedAt: new Date(Date.now() - 24 * 60 * 60 * 1000 - 1000) },
    });
    assert.equal((await reveal(ids[50], viewerCookie, "192.0.2.1")).status, 200);

    await prisma.contactReveal.createMany({
      data: ids.slice(0, 49).map((listingId) => ({ userId: concurrentViewer.id, listingId, revealedAt: now })),
    });
    const userRace = await Promise.all([
      reveal(ids[49], concurrentCookie, "192.0.2.2"),
      reveal(ids[50], concurrentCookie, "192.0.2.2"),
    ]);
    assert.deepEqual(userRace.map((response) => response.status).sort(), [200, 429]);

    const sharedIp = "192.0.2.3";
    await prisma.contactRevealIp.createMany({
      data: ids.slice(0, 199).map((listingId) => ({ ipHash: ipHash(sharedIp), listingId, revealedAt: now })),
    });
    const ipRace = await Promise.all([
      reveal(ids[199], ipCookieA, sharedIp),
      reveal(ids[200], ipCookieB, sharedIp),
    ]);
    assert.deepEqual(ipRace.map((response) => response.status).sort(), [200, 429]);
    assert.equal(await prisma.contactRevealIp.count({ where: { ipHash: ipHash(sharedIp) } }), 200);
    const alreadyOpened = ipRace[0].status === 200 ? ids[199] : ids[200];
    assert.equal((await reveal(alreadyOpened, ipCookieA, sharedIp)).status, 200);
    assert.equal((await reveal(ids[201], ipCookieA, sharedIp)).status, 429);
    assert.equal((await reveal(ids[201], ownerCookie)).status, 200);
    assert.equal((await reveal(ids[201], adminCookie)).status, 200);

    await prisma.listing.update({ where: { id: ids[204] }, data: { isPaused: true } });
    assert.equal((await reveal(ids[204], viewerCookie, "192.0.2.10")).status, 404);
    assert.equal((await reveal(ids[204], ownerCookie)).status, 200);
    assert.equal((await reveal(ids[204], adminCookie)).status, 200);
  } finally {
    await prisma.$disconnect();
  }
});

test("local direct access can use the explicit loopback-only mode", {
  skip: !databaseUrl || !localBaseUrl || !process.env.JWT_SECRET,
}, async () => {
  assert.ok(databaseUrl && localBaseUrl && process.env.JWT_SECRET);
  assert.equal(new URL(databaseUrl).hostname, "127.0.0.1");
  assert.equal(new URL(databaseUrl).pathname, "/contact_reveal_integration_test");
  assert.equal(new URL(localBaseUrl).hostname, "127.0.0.1");
  process.env.DATABASE_URL = databaseUrl;
  const { prisma } = await import("../src/lib/prisma");
  try {
    const owner = await prisma.user.create({
      data: { name: "Owner", email: `${randomUUID()}@example.invalid`, passwordHash: "test", emailVerifiedAt: new Date() },
    });
    const viewer = await prisma.user.create({
      data: { name: "Viewer", email: `${randomUUID()}@example.invalid`, passwordHash: "test", emailVerifiedAt: new Date() },
    });
    const key = randomUUID();
    const category = await prisma.category.create({ data: { name: key, slug: key } });
    const listing = await prisma.listing.create({
      data: {
        userId: owner.id, categoryId: category.id, type: "sell", title: "Test listing",
        description: "Test description", locations: [], contactPhone: "test", status: "approved",
      },
    });
    const jwt = await new SignJWT({ sub: String(viewer.id), email: viewer.email, name: "Viewer", role: "user" })
      .setProtectedHeader({ alg: "HS256" }).setExpirationTime("5m")
      .sign(new TextEncoder().encode(process.env.JWT_SECRET));
    const response = await fetch(new URL(`/api/listings/${listing.id}/contacts`, localBaseUrl), {
      method: "POST", headers: { cookie: `lbs_token=${jwt}` },
    });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).contacts.phone, "test");
  } finally {
    await prisma.$disconnect();
  }
});

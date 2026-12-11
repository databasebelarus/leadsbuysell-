import assert from "node:assert/strict";
import { test } from "node:test";
import { SignJWT } from "jose";

const baseUrl = process.env.MAX_TEST_BASE_URL;
const databaseUrl = process.env.MAX_TEST_DATABASE_URL;

test("MAX contacts are saved and exposed only to signed-in users", {
  skip: !baseUrl || !databaseUrl,
}, async () => {
  assert.ok(baseUrl);
  assert.ok(databaseUrl);
  assert.ok(process.env.JWT_SECRET);
  assert.equal(new URL(baseUrl).hostname, "127.0.0.1");
  assert.equal(new URL(databaseUrl).hostname, "127.0.0.1");
  assert.equal(new URL(databaseUrl).pathname, "/max_integration_test");

  const token = await new SignJWT({
    sub: "999001", email: "test@example.invalid", name: "Test", role: "admin",
  }).setProtectedHeader({ alg: "HS256" }).setExpirationTime("5m")
    .sign(new TextEncoder().encode(process.env.JWT_SECRET));
  const headers = { cookie: `lbs_token=${token}`, "Content-Type": "application/json" };
  const endpoint = new URL("/api/listings", baseUrl);
  const body = {
    type: "buy", categoryId: 999001, title: "Test MAX contact",
    description: "A test listing description", locations: ["Россия"], contactMax: "@max-test",
  };
  const create = await fetch(endpoint, { method: "POST", headers, body: JSON.stringify(body) });
  assert.equal(create.status, 201);
  const created = (await create.json()).listing;
  assert.equal(created.contactMax, "@max-test");
  assert.equal("contactWhatsapp" in created, false);

  const detail = new URL(`/api/listings/${created.id}`, baseUrl);
  const owner = await fetch(detail, { headers });
  assert.equal((await owner.json()).listing.contactMax, "@max-test");
  const edit = await fetch(detail, {
    method: "PUT", headers, body: JSON.stringify({ ...body, contactMax: "updated-max" }),
  });
  assert.equal(edit.status, 200);
  assert.equal((await edit.json()).listing.contactMax, "updated-max");
  const legacyOnly = await fetch(endpoint, {
    method: "POST", headers,
    body: JSON.stringify({ ...body, contactMax: null, contactWhatsapp: "legacy" }),
  });
  assert.equal(legacyOnly.status, 400);

  const publicDetail = await fetch(new URL("/api/listings/999001", baseUrl));
  assert.equal(publicDetail.status, 200);
  const publicListing = (await publicDetail.json()).listing;
  assert.equal(publicListing.contactMax, null);
  assert.equal("contactWhatsapp" in publicListing, false);
});

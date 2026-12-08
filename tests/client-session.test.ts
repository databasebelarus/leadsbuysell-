import assert from "node:assert/strict";
import { test } from "node:test";
import { fetchSessionUser } from "../src/lib/client-session";

test("session check treats unavailable, empty, or invalid responses as a guest", async (t) => {
  const responses = [
    new Response(null, { status: 401 }),
    new Response(null, { status: 403 }),
    new Response("", { status: 200 }),
    new Response("{", { status: 200 }),
    new Response('{"user":{"role":"admin"}}', { status: 200 }),
  ];
  const fetchMock = t.mock.method(globalThis, "fetch", async () => {
    const response = responses.shift();
    if (!response) throw new Error("network unavailable");
    return response;
  });
  for (let i = 0; i < 6; i++) {
    assert.equal(await fetchSessionUser(), null);
  }
  assert.equal(fetchMock.mock.callCount(), 6);
});

test("session check accepts a valid authenticated user", async (t) => {
  const user = { id: 1, email: "user@example.invalid", name: "User", role: "user" };
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ user }),
  );
  assert.deepEqual(await fetchSessionUser(), user);
});

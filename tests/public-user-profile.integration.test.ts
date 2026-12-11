import assert from "node:assert/strict";
import { test } from "node:test";

const baseUrl = process.env.PUBLIC_PROFILE_TEST_BASE_URL;

test("public profiles show only active listings and link from listings", { skip: !baseUrl }, async () => {
  assert.ok(baseUrl);
  assert.equal(new URL(baseUrl).hostname, "127.0.0.1");
  const get = (path: string) => fetch(new URL(path, baseUrl));
  const first = await get("/users/999001");
  assert.equal(first.status, 200);
  const html = await first.text();
  assert.match(html, /Telegram test/);
  assert.match(html, /Активных объявлений: <!-- -->13/);
  assert.match(html, /href="\/users\/999001\?page=2"/);
  assert.match(html, /name="robots" content="noindex, follow"/);
  assert.doesNotMatch(html, /telegram-test@example\.invalid|Pending retry|Paused/);
  const firstIds = new Set([...html.matchAll(/href="\/listings\/(\d+)"/g)].map((match) => match[1]));
  assert.equal(firstIds.size, 12);

  const second = await get("/users/999001?page=2");
  assert.equal(second.status, 200);
  const secondHtml = await second.text();
  const secondIds = new Set([...secondHtml.matchAll(/href="\/listings\/(\d+)"/g)].map((match) => match[1]));
  assert.equal(secondIds.size, 1);
  assert.ok([...secondIds].every((id) => !firstIds.has(id)));
  for (const path of ["/users/999001?page=3", "/users/999002", "/users/999999", "/users/1e3"]) {
    const response = await get(path);
    const body = await response.text();
    assert.ok(response.status === 404 || body.includes("NEXT_HTTP_ERROR_FALLBACK;404"));
    assert.doesNotMatch(body, /Telegram user|Активных объявлений/);
  }

  const home = await get("/");
  assert.equal(home.status, 200);
  assert.match(await home.text(), /href="\/users\/999001"/);
  const detail = await get("/listings/999001");
  assert.equal(detail.status, 200);
  assert.match(await detail.text(), /href="\/users\/999001"/);
});

import assert from "node:assert/strict";
import { test } from "node:test";

process.env.DATABASE_URL = "mysql://test:test@127.0.0.1:1/test";

test("Telegram message excludes description and contacts", async () => {
  const { telegramListingText } = await import("../src/lib/telegram-listings");
  const listing = {
    id: 123,
    type: "buy" as const,
    title: "Тестовое объявление",
    description: "Контакт в описании: +375 29 123-45-67",
    contactPhone: "+375 29 123-45-67",
    locations: ["Россия", "Беларусь"],
    category: { name: "Авто" },
  };
  const text = telegramListingText(listing);
  assert.match(text, /^Куплю лиды\nТестовое объявление\nКатегория: Авто\nГеография: Россия, Беларусь/);
  assert.ok(!text.includes(listing.description));
  assert.ok(!text.includes(listing.contactPhone));
  assert.ok(text.endsWith("https://leadsbuysell.ru/listings/123"));
  assert.ok(text.length < 4096);
});

test("Telegram delivery distinguishes success, rate limits and uncertain outcomes", async () => {
  const { sendTelegramListing } = await import("../src/lib/telegram-listings");
  const config = { token: "test-token", chatId: "@test_channel" };
  const success: typeof fetch = async (_url, init) => {
    assert.deepEqual(JSON.parse(String(init?.body)), { chat_id: "@test_channel", text: "test" });
    return Response.json({ ok: true, result: { message_id: 42 } });
  };
  assert.deepEqual(await sendTelegramListing(config, "test", success), { status: "sent", messageId: 42 });
  const limited: typeof fetch = async () => Response.json(
    { ok: false, error_code: 429, parameters: { retry_after: 30 } }, { status: 429 },
  );
  assert.deepEqual(await sendTelegramListing(config, "test", limited), { status: "retry", delaySeconds: 30, errorCode: 429 });
  const forbidden: typeof fetch = async () => Response.json({ ok: false, error_code: 403 }, { status: 403 });
  assert.deepEqual(await sendTelegramListing(config, "test", forbidden), { status: "failed", errorCode: 403 });
  const networkError: typeof fetch = async () => { throw new Error("network error"); };
  assert.deepEqual(await sendTelegramListing(config, "test", networkError), { status: "uncertain", errorCode: null });
  const malformed: typeof fetch = async () => new Response("{", { status: 200 });
  assert.deepEqual(await sendTelegramListing(config, "test", malformed), { status: "uncertain", errorCode: 200 });
  const serverError: typeof fetch = async () => Response.json({ ok: false, error_code: 500 }, { status: 500 });
  assert.deepEqual(await sendTelegramListing(config, "test", serverError), { status: "uncertain", errorCode: 500 });
  const missingRetry: typeof fetch = async () => Response.json({ ok: false, error_code: 429 }, { status: 429 });
  assert.deepEqual(await sendTelegramListing(config, "test", missingRetry), { status: "uncertain", errorCode: 429 });
});

test("Telegram bot identity is validated and lookup errors do not expose the token", async () => {
  const { getTelegramBotIdentity, TelegramBotLookupError } = await import("../src/lib/telegram-listings");
  const token = "test-token";
  const success: typeof fetch = async (_url, init) => {
    assert.equal(init?.method, "POST");
    return Response.json({ ok: true, result: { is_bot: true, first_name: "Test bot", username: "test_bot" } });
  };
  assert.deepEqual(await getTelegramBotIdentity(token, success), { name: "Test bot", username: "test_bot" });
  const noUsername: typeof fetch = async () => Response.json({
    ok: true, result: { is_bot: true, first_name: "Test bot" },
  });
  assert.deepEqual(await getTelegramBotIdentity(token, noUsername), { name: "Test bot", username: null });
  const invalid: typeof fetch = async () => Response.json({ ok: true, result: { is_bot: false, first_name: "User" } });
  const network: typeof fetch = async () => { throw new Error(`Request failed for ${token}`); };
  const denied: typeof fetch = async () => Response.json({ ok: false }, { status: 401 });
  for (const fetcher of [invalid, network, denied]) {
    await assert.rejects(getTelegramBotIdentity(token, fetcher), (error: unknown) =>
      error instanceof TelegramBotLookupError && !error.message.includes(token));
  }
});

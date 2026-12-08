import assert from "node:assert/strict";
import { test } from "node:test";
import { readJsonResponse } from "../src/lib/client-json";

test("JSON responses reject HTTP errors, empty bodies, and malformed JSON", async () => {
  await assert.rejects(
    readJsonResponse(new Response("{", { status: 503 }), "Ошибка загрузки"),
    { message: "Ошибка загрузки" },
  );
  await assert.rejects(readJsonResponse(new Response("")), { message: "Получен пустой ответ сервера" });
  await assert.rejects(readJsonResponse(new Response("{")), { message: "Получен некорректный ответ сервера" });
  assert.deepEqual(await readJsonResponse(Response.json({ items: [] })), { items: [] });
});

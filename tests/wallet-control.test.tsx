import assert from "node:assert/strict";
import { test } from "node:test";
import type { ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { WalletTopupRow } from "../src/components/WalletControl";

const expiry = Date.parse("2030-01-01T00:15:00.000Z");
const order: ComponentProps<typeof WalletTopupRow>["order"] = {
  id: "test",
  amountMinor: 1000,
  status: "pending",
  paymentUrl: "https://gateway.example/pay",
  expiresAt: new Date(expiry).toISOString(),
};
const render = (overrides: Partial<typeof order> = {}, now: number | null = expiry - 900_000) =>
  renderToStaticMarkup(<WalletTopupRow order={{ ...order, ...overrides }} now={now} busy={false} onRetry={() => {}} onClockUpdate={() => {}} />);

test("payment link counts down to the gateway expiry and disappears at expiry", () => {
  assert.match(render(), /Осталось 15:00/);
  assert.match(render({}, expiry - 1000), /Осталось 0:01/);
  assert.match(render(), /Перейти к оплате/);
  const expired = render({}, expiry);
  assert.match(expired, /срок оплаты истёк/);
  assert.doesNotMatch(expired, /Перейти к оплате|href=/);
  assert.doesNotMatch(render(), /Скрыть счёт/);
});

test("a missing or invalid expiry does not expose a payment link", () => {
  for (const expiresAt of [null, "invalid"]) {
    const html = render({ expiresAt });
    assert.match(html, /срок оплаты недоступен/);
    assert.doesNotMatch(html, /href=/);
  }
});

test("creating and review invoices do not expose a payment link", () => {
  const renderStatus = (status: "creating" | "review") => renderToStaticMarkup(
    <WalletTopupRow order={{ ...order, status }} now={expiry - 1000} busy={false} onRetry={() => {}} onClockUpdate={() => {}} />,
  );
  assert.match(renderStatus("creating"), /Повторить запрос/);
  assert.match(renderStatus("review"), /требует проверки администратором/);
  assert.doesNotMatch(renderStatus("creating") + renderStatus("review"), /href=/);
});

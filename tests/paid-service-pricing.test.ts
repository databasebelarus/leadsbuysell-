import assert from "node:assert/strict";
import { test } from "node:test";
import { formatServicePrice, isPaidServiceCurrency, parseServicePrice } from "../src/lib/paid-service-pricing";

test("service prices are exact minor units and empty disables a service", () => {
  assert.equal(parseServicePrice(""), null);
  assert.equal(parseServicePrice("10.01"), 1001);
  assert.equal(formatServicePrice(1001), "10.01");
  for (const value of ["0", "-1", "1.001", "1e2", "1000000.01", " 1", "01", 1]) {
    assert.equal(parseServicePrice(value), undefined);
  }
});

test("only configured price currencies are accepted", () => {
  assert.equal(isPaidServiceCurrency("USD"), true);
  assert.equal(isPaidServiceCurrency("RUB"), true);
  assert.equal(isPaidServiceCurrency("USDT"), false);
});

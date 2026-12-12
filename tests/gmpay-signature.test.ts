import assert from "node:assert/strict";
import { test } from "node:test";
import {
  sameGmpayAmount,
  signGmpay,
  verifyGmpaySignature,
} from "../src/lib/gmpay-signature";

test("GMPay signing matches the upstream HMAC test vector", () => {
  const parameters = {
    pid: "gmp_merchant",
    order_id: "ORDER-1001",
    currency: "cny",
    token: "usdt",
    network: "tron",
    amount: 100,
    notify_url: "https://merchant.example/notify",
    redirect_url: "",
    name: null,
    signature: "ignored",
  };
  assert.equal(
    signGmpay(parameters, "merchant-secret"),
    "c6e53cbcc50ed62160c4e9689bb5d266376baa2b15a2c054db88350f2f20f4b3",
  );
});

test("GMPay verification rejects altered and ambiguous notifications", () => {
  const parameters = { order_id: "test-1", amount: "1.00", status: 2 };
  const signature = signGmpay(parameters, "test-secret");
  assert.equal(verifyGmpaySignature({ ...parameters, signature }, "test-secret"), true);
  assert.equal(verifyGmpaySignature({ ...parameters, amount: "2.00", signature }, "test-secret"), false);
  assert.equal(verifyGmpaySignature({ ...parameters, signature: signature.toUpperCase() }, "test-secret"), false);
  assert.throws(() => signGmpay({ order_id: "item&status=2" }, "test-secret"));
});

test("GMPay amounts are compared without rounding", () => {
  assert.equal(sameGmpayAmount("1.00", "1", 2), true);
  assert.equal(sameGmpayAmount("1.000000", "1.0", 6), true);
  assert.equal(sameGmpayAmount("1.000001", "1", 6), false);
  assert.equal(sameGmpayAmount("1.001", "1", 2), false);
  assert.equal(sameGmpayAmount("1e0", "1", 2), false);
  assert.equal(sameGmpayAmount("-1", "-1", 2), false);
});

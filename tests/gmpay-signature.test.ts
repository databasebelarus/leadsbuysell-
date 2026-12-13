import assert from "node:assert/strict";
import { test } from "node:test";
import {
  sameGmpayAmount,
  signGmpay,
  verifyGmpaySignature,
} from "../src/lib/gmpay-signature";
import { gmpayTestConfig, queryGmpayOrder } from "../src/lib/gmpay-test-gateway";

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

test("GMPay validates Ethereum and Solana against the configured networks", async (t) => {
  const keys = ["GMPAY_TEST_ENABLED", "GMPAY_TEST_PID", "GMPAY_TEST_SECRET", "GMPAY_TEST_NETWORK", "GMPAY_TEST_ALLOWED_NETWORKS", "GMPAY_TEST_BASE_URL"] as const;
  const saved = keys.map((key) => process.env[key]);
  process.env.GMPAY_TEST_ENABLED = "true";
  process.env.GMPAY_TEST_PID = "100000000001";
  process.env.GMPAY_TEST_SECRET = "test-only-signing-key";
  process.env.GMPAY_TEST_NETWORK = "";
  process.env.GMPAY_TEST_BASE_URL = "https://gateway.example";
  delete process.env.GMPAY_TEST_ALLOWED_NETWORKS;
  let network = "ethereum";
  t.mock.method(globalThis, "fetch", async () => Response.json({
    status_code: 200,
    data: {
      trade_id: "00000000000000000001", order_id: "test-order", amount: "1.00",
      currency: "USD", actual_amount: "1.000000", receive_address: "test-address",
      token: "USDT", network, status: 3, status_detail: "expired",
      expiration_time: 2_000_000_000, payment_url: "https://gateway.example/pay/test",
    },
  }));
  try {
    const config = gmpayTestConfig();
    assert.ok(config);
    const order = { id: "test-order", currency: "USD", amountMinor: 100 };
    assert.equal((await queryGmpayOrder(config, order))?.network, "ethereum");
    network = "solana";
    assert.equal((await queryGmpayOrder(config, order))?.network, "solana");
    process.env.GMPAY_TEST_ALLOWED_NETWORKS = "tron,bsc,polygon";
    const restricted = gmpayTestConfig();
    assert.ok(restricted);
    await assert.rejects(() => queryGmpayOrder(restricted, order), /неожиданные параметры/);
  } finally {
    keys.forEach((key, index) => {
      const value = saved[index];
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    });
  }
});

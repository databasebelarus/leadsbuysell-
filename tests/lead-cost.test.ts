import assert from "node:assert/strict";
import { test } from "node:test";
import { calculateLeadCost } from "../src/lib/lead-cost";

test("calculates cost using consecutive loss and qualification rates", () => {
  const result = calculateLeadCost("1000", "20", "25", "50");
  assert.equal(result.status, "ok");
  if (result.status === "ok") assert.ok(Math.abs(result.cost - 3333.333333333333) < 0.000001);
  assert.deepEqual(calculateLeadCost("1000", "0", "0", "100"), { status: "ok", cost: 1000 });
  assert.deepEqual(calculateLeadCost("0", "0", "0", "100"), { status: "ok", cost: 0 });
});

test("reports when no qualified leads remain", () => {
  assert.equal(calculateLeadCost("1000", "100", "0", "100").status, "no-leads");
  assert.equal(calculateLeadCost("1000", "0", "100", "100").status, "no-leads");
  assert.equal(calculateLeadCost("1000", "0", "0", "0").status, "no-leads");
});

test("rejects incomplete or out-of-range values", () => {
  assert.equal(calculateLeadCost("", "0", "0", "100").status, "invalid");
  assert.equal(calculateLeadCost("-1", "0", "0", "100").status, "invalid");
  assert.equal(calculateLeadCost("1000", "101", "0", "100").status, "invalid");
  assert.equal(calculateLeadCost("1000", "0", "-1", "100").status, "invalid");
  assert.equal(calculateLeadCost("Infinity", "0", "0", "100").status, "invalid");
});

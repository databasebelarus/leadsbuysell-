import assert from "node:assert/strict";
import { test } from "node:test";
import { calculateBreakEvenPrice, calculateSalesPlan } from "../src/lib/lead-planning";

test("calculates break-even lead price from profit and conversion", () => {
  assert.equal(calculateBreakEvenPrice("10000", "10"), 1000);
  assert.equal(calculateBreakEvenPrice("10000", "0"), 0);
  assert.equal(calculateBreakEvenPrice("0", "100"), 0);
  assert.equal(calculateBreakEvenPrice("", "10"), null);
  assert.equal(calculateBreakEvenPrice("-1", "10"), null);
  assert.equal(calculateBreakEvenPrice("10000", "101"), null);
});

test("calculates a whole number of leads and budget for a sales plan", () => {
  assert.deepEqual(calculateSalesPlan("10", "10", "1000"), { status: "ok", leads: 100, budget: 100000 });
  assert.deepEqual(calculateSalesPlan("1", "30", "500"), { status: "ok", leads: 4, budget: 2000 });
  assert.deepEqual(calculateSalesPlan("21", "35", "500"), { status: "ok", leads: 60, budget: 30000 });
  assert.deepEqual(calculateSalesPlan("0", "0", "500"), { status: "ok", leads: 0, budget: 0 });
  assert.equal(calculateSalesPlan("1", "0", "500").status, "no-conversion");
  assert.equal(calculateSalesPlan("1.5", "10", "500").status, "invalid");
  assert.equal(calculateSalesPlan("1", "101", "500").status, "invalid");
  assert.equal(calculateSalesPlan("1", "10", "").status, "invalid");
  assert.equal(calculateSalesPlan("1", "10", "-1").status, "invalid");
});

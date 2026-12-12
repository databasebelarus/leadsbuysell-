import assert from "node:assert/strict";
import { test } from "node:test";
import { hasPlacementTime, newPlacementPeriod, transitionPlacementPeriod } from "../src/lib/paid-placement";

const day = 24 * 60 * 60 * 1000;

test("a paused placement retains its remaining time until publication resumes", () => {
  const start = new Date("2026-01-01T00:00:00Z");
  const initial = newPlacementPeriod(start, true);
  const paused = transitionPlacementPeriod(initial, false, new Date(start.getTime() + 2 * day));
  assert.equal(hasPlacementTime(paused, new Date(start.getTime() + 50 * day)), true);
  const resumed = transitionPlacementPeriod(paused, true, new Date(start.getTime() + 50 * day));
  assert.equal(resumed.paidPlacementUntil?.getTime(), start.getTime() + 58 * day);
  assert.equal(hasPlacementTime(resumed, new Date(start.getTime() + 58 * day)), false);
});

test("expired placements are not revived by pausing; payments while hidden start frozen", () => {
  const start = new Date("2026-01-01T00:00:00Z");
  const expired = transitionPlacementPeriod(newPlacementPeriod(start, true), false, new Date(start.getTime() + 11 * day));
  assert.equal(expired.paidPlacementPausedAt, null);
  assert.equal(hasPlacementTime(expired, new Date(start.getTime() + 11 * day)), false);
  const hidden = newPlacementPeriod(start, false);
  const resumed = transitionPlacementPeriod(hidden, true, new Date(start.getTime() + 20 * day));
  assert.equal(resumed.paidPlacementUntil?.getTime(), start.getTime() + 30 * day);
});

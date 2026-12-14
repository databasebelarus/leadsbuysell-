import assert from "node:assert/strict";
import { test } from "node:test";
import {
  formatPlacementDuration,
  formatPlacementRemaining,
  hasPlacementTime,
  newPlacementPeriod,
  parsePlacementDuration,
  transitionPlacementPeriod,
} from "../src/lib/paid-placement";

const day = 24 * 60 * 60 * 1000;

test("a paused placement retains its remaining time until publication resumes", () => {
  const start = new Date("2026-01-01T00:00:00Z");
  const initial = newPlacementPeriod(start, true, 10);
  const paused = transitionPlacementPeriod(initial, false, new Date(start.getTime() + 2 * day));
  assert.equal(hasPlacementTime(paused, new Date(start.getTime() + 50 * day)), true);
  const resumed = transitionPlacementPeriod(paused, true, new Date(start.getTime() + 50 * day));
  assert.equal(resumed.paidPlacementUntil?.getTime(), start.getTime() + 58 * day);
  assert.equal(hasPlacementTime(resumed, new Date(start.getTime() + 58 * day)), false);
});

test("expired placements are not revived by pausing; payments while hidden start frozen", () => {
  const start = new Date("2026-01-01T00:00:00Z");
  const expired = transitionPlacementPeriod(newPlacementPeriod(start, true, 10), false, new Date(start.getTime() + 11 * day));
  assert.equal(expired.paidPlacementPausedAt, null);
  assert.equal(hasPlacementTime(expired, new Date(start.getTime() + 11 * day)), false);
  const hidden = newPlacementPeriod(start, false, 10);
  const resumed = transitionPlacementPeriod(hidden, true, new Date(start.getTime() + 20 * day));
  assert.equal(resumed.paidPlacementUntil?.getTime(), start.getTime() + 30 * day);
});

test("configured duration and countdown preserve the time remaining during a pause", () => {
  const start = new Date("2026-01-01T00:00:00Z");
  const initial = newPlacementPeriod(start, true, 7);
  assert.equal(initial.paidPlacementUntil?.getTime(), start.getTime() + 7 * day);
  const paused = transitionPlacementPeriod(initial, false, new Date(start.getTime() + 2 * day));
  const end = paused.paidPlacementUntil!.toISOString();
  const pause = paused.paidPlacementPausedAt!.toISOString();
  assert.equal(formatPlacementRemaining(end, null, start.getTime() + day), "6 д. 00:00:00");
  assert.equal(formatPlacementRemaining(end, pause, start.getTime() + 50 * day), "5 д. 00:00:00");
  assert.equal(formatPlacementRemaining(end, null, start.getTime() + 7 * day - 1000), "0 д. 00:00:01");
  assert.equal(formatPlacementRemaining(end, null, start.getTime() + 8 * day), "0 д. 00:00:00");
  assert.equal(formatPlacementRemaining("invalid", null, start.getTime()), null);
});

test("placement duration accepts whole days from 1 to 365", () => {
  for (const [input, expected] of [["1", 1], ["7", 7], ["365", 365]] as const) {
    assert.equal(parsePlacementDuration(input), expected);
  }
  for (const input of ["", "0", "366", "1.5", "-1", "01", 7]) {
    assert.equal(parsePlacementDuration(input), undefined);
  }
  assert.equal(formatPlacementDuration(1), "1 день");
  assert.equal(formatPlacementDuration(2), "2 дня");
  assert.equal(formatPlacementDuration(11), "11 дней");
  assert.equal(formatPlacementDuration(21), "21 день");
});

test("unchanged placement transitions return only placement fields", () => {
  const start = new Date("2026-01-01T00:00:00Z");
  const period = { ...newPlacementPeriod(start, false, 7), unrelatedListingField: "ignored" };
  assert.deepEqual(transitionPlacementPeriod(period, false, start), {
    paidPlacementUntil: period.paidPlacementUntil,
    paidPlacementPausedAt: period.paidPlacementPausedAt,
  });
});

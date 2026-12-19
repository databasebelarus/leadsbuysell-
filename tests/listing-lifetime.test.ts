import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DEFAULT_LISTING_LIFETIME_DAYS,
  MAX_LISTING_LIFETIME_DAYS,
  listingLifetimeCutoff,
  parseListingLifetimeDays,
} from "../src/lib/listing-lifetime";
import { newPlacementListingUpdate } from "../src/lib/paid-placement";

const day = 24 * 60 * 60 * 1000;

test("listing lifetime accepts whole numbers within range", () => {
  assert.equal(parseListingLifetimeDays("31"), 31);
  assert.equal(parseListingLifetimeDays("1"), 1);
  assert.equal(parseListingLifetimeDays(String(MAX_LISTING_LIFETIME_DAYS)), MAX_LISTING_LIFETIME_DAYS);
});

test("listing lifetime rejects invalid values", () => {
  for (const value of ["0", "-1", "1.5", "abc", "366", " 31", 31, null, undefined, ""]) {
    assert.equal(parseListingLifetimeDays(value), undefined);
  }
});

test("default lifetime keeps the previous 31 day behaviour", () => {
  assert.equal(DEFAULT_LISTING_LIFETIME_DAYS, 31);
});

test("cutoff is measured back from now by the configured number of days", () => {
  const now = new Date("2030-03-01T12:00:00Z");
  assert.equal(listingLifetimeCutoff(now, 31).getTime(), now.getTime() - 31 * day);
  assert.equal(listingLifetimeCutoff(now, 1).getTime(), now.getTime() - day);
});

test("paid placement refreshes the listing lifetime so the paid period is not lost", () => {
  const now = new Date("2030-03-01T12:00:00Z");
  const update = newPlacementListingUpdate(now, true, 10);
  assert.equal(update.lastRefreshedAt.getTime(), now.getTime());
  assert.equal(update.paidPlacementUntil.getTime(), now.getTime() + 10 * day);
  assert.equal(update.paidPlacementPausedAt, null);
});

test("placement of a hidden listing still refreshes the lifetime and freezes the period", () => {
  const now = new Date("2030-03-01T12:00:00Z");
  const update = newPlacementListingUpdate(now, false, 10);
  assert.equal(update.lastRefreshedAt.getTime(), now.getTime());
  assert.equal(update.paidPlacementPausedAt?.getTime(), now.getTime());
});

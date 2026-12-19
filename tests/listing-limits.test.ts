import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DEFAULT_LISTINGS_PER_CATEGORY_LIMIT,
  MAX_LISTINGS_PER_CATEGORY_LIMIT,
  parseListingsPerCategoryLimit,
} from "../src/lib/listing-limits";
import {
  DELETED_LISTING_RETENTION_MS,
  expiredDeletedWhere,
} from "../src/lib/deleted-listings";

test("category limit accepts whole numbers within range and empty input", () => {
  assert.equal(parseListingsPerCategoryLimit("3"), 3);
  assert.equal(parseListingsPerCategoryLimit("1"), 1);
  assert.equal(parseListingsPerCategoryLimit(String(MAX_LISTINGS_PER_CATEGORY_LIMIT)), MAX_LISTINGS_PER_CATEGORY_LIMIT);
  assert.equal(parseListingsPerCategoryLimit(""), null);
});

test("category limit rejects invalid values", () => {
  for (const value of ["0", "-1", "1.5", "abc", "101", " 3", 3, null, undefined]) {
    assert.equal(parseListingsPerCategoryLimit(value), undefined);
  }
});

test("default category limit is three listings", () => {
  assert.equal(DEFAULT_LISTINGS_PER_CATEGORY_LIMIT, 3);
});

test("deleted listings are purged only after the retention window", () => {
  const now = new Date("2030-01-31T00:00:00Z");
  const where = expiredDeletedWhere(now);
  const cutoff = (where.deletedAt as { lt: Date }).lt;
  assert.equal(
    now.getTime() - cutoff.getTime(),
    DELETED_LISTING_RETENTION_MS,
  );
  assert.equal(DELETED_LISTING_RETENTION_MS, 30 * 24 * 60 * 60 * 1000);
});

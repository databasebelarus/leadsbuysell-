import assert from "node:assert/strict";
import { test } from "node:test";
import { formatDate, formatDateTime } from "../src/lib/format";

test("dates use Minsk time regardless of the runtime time zone", () => {
  const previous = process.env.TZ;
  const instant = "2026-12-07T22:15:03.907Z";
  try {
    process.env.TZ = "UTC";
    const utcDate = formatDate(instant);
    const utcDateTime = formatDateTime(instant);
    process.env.TZ = "America/Los_Angeles";
    assert.equal(formatDate(new Date(instant)), utcDate);
    assert.equal(formatDateTime(new Date(instant)), utcDateTime);
    assert.match(utcDate, /^08 /);
    assert.match(utcDateTime, /^08\.12\.2026,?\s+01:15$/);
    assert.match(formatDate("2026-12-07T20:59:00Z"), /^07 /);
  } finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { SECURITY_HEADERS } from "../src/lib/security-headers";

function headerValue(key: string) {
  return SECURITY_HEADERS.find((header) => header.key === key)?.value;
}

test("transport and framing protections are present", () => {
  assert.equal(
    headerValue("Strict-Transport-Security"),
    "max-age=31536000; includeSubDomains",
  );
  assert.equal(headerValue("X-Content-Type-Options"), "nosniff");
  assert.equal(headerValue("X-Frame-Options"), "SAMEORIGIN");
});

test("referrer and browser feature policies are restricted", () => {
  assert.equal(
    headerValue("Referrer-Policy"),
    "strict-origin-when-cross-origin",
  );
  assert.equal(
    headerValue("Permissions-Policy"),
    "camera=(), microphone=(), geolocation=(), payment=()",
  );
});

test("no CSP is shipped before report-only validation", () => {
  assert.equal(headerValue("Content-Security-Policy"), undefined);
  assert.equal(headerValue("Content-Security-Policy-Report-Only"), undefined);
});

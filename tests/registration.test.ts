import assert from "node:assert/strict";
import { test } from "node:test";
import { decideRegistration } from "../src/lib/registration";

test("a new email starts a fresh registration", () => {
  assert.equal(decideRegistration(null), "create");
});

test("an unconfirmed account continues registration instead of blocking it", () => {
  assert.equal(
    decideRegistration({ emailVerifiedAt: null, isBlocked: false }),
    "resend-verification",
  );
});

test("a confirmed or blocked account is rejected", () => {
  assert.equal(
    decideRegistration({ emailVerifiedAt: new Date(), isBlocked: false }),
    "reject",
  );
  assert.equal(
    decideRegistration({ emailVerifiedAt: null, isBlocked: true }),
    "reject",
  );
  assert.equal(
    decideRegistration({ emailVerifiedAt: new Date(), isBlocked: true }),
    "reject",
  );
});

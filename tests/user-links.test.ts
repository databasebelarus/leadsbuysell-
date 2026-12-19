import assert from "node:assert/strict";
import { test } from "node:test";
import { userProfileHref } from "../src/lib/user-links";

test("administrators open the admin card with full account data", () => {
  assert.equal(userProfileHref(7, true), "/admin/users/7");
});

test("regular visitors and users open the public profile", () => {
  assert.equal(userProfileHref(7, false), "/users/7");
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { userReportSchema } from "../src/lib/user-reports";

test("user report subject and text are validated", () => {
  assert.equal(
    userReportSchema.safeParse({
      subject: "Спам",
      text: "Это подробная жалоба с достаточным текстом.",
    }).success,
    true,
  );

  assert.equal(
    userReportSchema.safeParse({
      subject: "x",
      text: "коротко",
    }).success,
    false,
  );

  assert.equal(
    userReportSchema.safeParse({
      subject: "Спам",
      text: "x".repeat(19),
    }).success,
    false,
  );

  assert.equal(
    userReportSchema.safeParse({
      subject: "Спам",
      text: "x".repeat(20),
    }).success,
    true,
  );
});

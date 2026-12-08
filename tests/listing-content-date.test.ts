import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { prisma } from "../src/lib/prisma";

test("listing content dates survive view counts and bumps, and can remain unknown", async () => {
  const rollback = new Error("rollback test fixtures");
  try {
    await assert.rejects(
      prisma.$transaction(async (tx) => {
        const key = randomUUID();
        const user = await tx.user.create({
          data: { email: `${key}@example.invalid`, passwordHash: "test", name: "Test" },
        });
        const category = await tx.category.create({ data: { name: key, slug: key } });
        const data = {
          userId: user.id,
          categoryId: category.id,
          title: "Test listing",
          description: "Test listing",
          locations: [],
          type: "sell" as const,
        };
        const listing = await tx.listing.create({ data });
        assert.ok(listing.contentUpdatedAt);

        const afterActivity = await tx.listing.update({
          where: { id: listing.id },
          data: { viewCount: { increment: 1 }, bumpedAt: new Date() },
        });
        assert.equal(afterActivity.contentUpdatedAt?.getTime(), listing.contentUpdatedAt.getTime());

        const editedAt = new Date("2024-01-01T00:00:00Z");
        const edited = await tx.listing.update({
          where: { id: listing.id },
          data: { title: "Edited", contentUpdatedAt: editedAt },
        });
        assert.equal(edited.contentUpdatedAt?.getTime(), editedAt.getTime());

        const legacy = await tx.listing.create({ data: { ...data, contentUpdatedAt: null } });
        assert.equal(legacy.contentUpdatedAt, null);
        throw rollback;
      }),
      (error: unknown) => error === rollback,
    );
  } finally {
    await prisma.$disconnect();
  }
});

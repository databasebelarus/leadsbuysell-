import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { listingActivityOrder, listingCreatedOrder } from "../src/lib/listings";
import { prisma } from "../src/lib/prisma";

test("new and bumped listings are ordered by activity; admin uses submission date", async () => {
  const rollback = new Error("rollback test fixtures");
  try {
    await assert.rejects(
      prisma.$transaction(async (tx) => {
        const key = randomUUID();
        const user = await tx.user.create({
          data: { email: `${key}@example.invalid`, passwordHash: "test", name: "Test" },
        });
        const category = await tx.category.create({
          data: { name: key, slug: key },
        });
        const base = {
          userId: user.id,
          categoryId: category.id,
          title: "Test listing",
          description: "Test listing",
          locations: [],
          type: "sell" as const,
        };
        const old = await tx.listing.create({
          data: {
            ...base,
            createdAt: new Date("2020-01-01T00:00:00Z"),
            bumpedAt: new Date("2020-03-01T00:00:00Z"),
            sortAt: new Date("2020-03-01T00:00:00Z"),
          },
        });
        const middle = await tx.listing.create({
          data: {
            ...base,
            createdAt: new Date("2020-04-01T00:00:00Z"),
            sortAt: new Date("2020-04-01T00:00:00Z"),
          },
        });
        const newest = await tx.listing.create({ data: base });
        assert.equal(newest.sortAt.getTime(), newest.createdAt.getTime());

        const orderedIds = async (
          orderBy: typeof listingActivityOrder | typeof listingCreatedOrder,
          skip = 0,
          take = 3,
        ) => (await tx.listing.findMany({
          where: { userId: user.id },
          select: { id: true },
          orderBy,
          skip,
          take,
        })).map((listing) => listing.id);

        assert.deepEqual(await orderedIds(listingActivityOrder), [newest.id, middle.id, old.id]);
        const bumpedAt = new Date(newest.sortAt.getTime() + 1000);
        await tx.listing.update({
          where: { id: old.id },
          data: { bumpedAt, sortAt: bumpedAt },
        });
        assert.deepEqual(await orderedIds(listingActivityOrder), [old.id, newest.id, middle.id]);
        assert.deepEqual(await orderedIds(listingActivityOrder, 1, 1), [newest.id]);
        assert.deepEqual(await orderedIds(listingCreatedOrder), [newest.id, middle.id, old.id]);

        await tx.listing.update({ where: { id: middle.id }, data: { sortAt: bumpedAt } });
        assert.deepEqual(await orderedIds(listingActivityOrder), [middle.id, old.id, newest.id]);
        throw rollback;
      }),
      (error: unknown) => error === rollback,
    );
  } finally {
    await prisma.$disconnect();
  }
});

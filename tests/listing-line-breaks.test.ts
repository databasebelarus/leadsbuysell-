import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ListingCard } from "../src/components/ListingCard";
import type { Listing } from "../src/lib/types";
import { listingSchema } from "../src/lib/validations";

test("listing descriptions preserve line breaks in validation and card previews", () => {
  const description = "Первая строка текста\nВторая строка\n\nПоследняя строка";
  const parsed = listingSchema.parse({
    type: "buy", categoryId: 1, title: "Тестовое объявление",
    description, locations: ["Россия"], contactMax: "@example",
  });
  assert.equal(parsed.description, description);
  const listing: Listing = {
    id: 1, userId: 1, categoryId: 1, type: "buy",
    title: parsed.title, description: parsed.description, locations: parsed.locations,
    contactTelegram: null, contactPhone: null, contactEmail: null, contactMax: "@example",
    status: "approved", isPaused: false, isPaidPlacement: false, bumpedAt: null,
    viewCount: 0, rejectionReason: null, createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
    category: { id: 1, name: "Категория", slug: "category" },
    user: { id: 1, name: "Автор" },
  };
  const html = renderToStaticMarkup(createElement(ListingCard, { listing }));
  assert.ok(html.includes(description));
  assert.match(html, /whitespace-pre-wrap/);
});

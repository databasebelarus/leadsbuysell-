import "dotenv/config";
import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ContactButtons } from "../src/components/ContactButtons";
import { serializeListing } from "../src/lib/listings";
import { listingSchema } from "../src/lib/validations";

const listing = {
  type: "buy",
  categoryId: 1,
  title: "Test listing",
  description: "A test listing description",
  locations: ["Россия"],
};

test("MAX is accepted as a contact and legacy WhatsApp is not", () => {
  const parsed = listingSchema.safeParse({ ...listing, contactMax: "  @example  " });
  assert.ok(parsed.success);
  assert.equal(parsed.data.contactMax, "@example");
  assert.equal(listingSchema.safeParse({ ...listing, contactMax: "x".repeat(51) }).success, false);
  assert.equal(listingSchema.safeParse({ ...listing, contactWhatsapp: "legacy" }).success, false);
  const withOtherContact = listingSchema.parse({ ...listing, contactPhone: "123", contactWhatsapp: "legacy" });
  assert.equal("contactWhatsapp" in withOtherContact, false);
});

test("MAX is hidden from guests and displayed as a copyable contact", () => {
  const record = {
    locations: [],
    contactTelegram: null,
    contactPhone: null,
    contactEmail: null,
    contactMax: "@example",
    sortAt: new Date(),
    lastRefreshedAt: new Date(),
    contentUpdatedAt: null,
  };
  assert.equal(serializeListing(record).contactMax, null);
  assert.equal(serializeListing(record, true).contactMax, "@example");
  const html = renderToStaticMarkup(createElement(ContactButtons, { max: "@example" }));
  assert.match(html, /MAX/);
  assert.match(html, /@example/);
  assert.doesNotMatch(html, /WhatsApp/);
});

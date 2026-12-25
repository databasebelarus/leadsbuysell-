import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { PaidServiceControl, type PaidServiceOffer } from "../src/components/PaidServiceControl";

const now = Date.parse("2030-01-01T00:00:00Z");
const offer: PaidServiceOffer = {
  enabled: true,
  currency: "USD",
  placementPriceMinor: 1000,
  bumpPriceMinor: null,
  placementSlotsLeft: 1,
  placementDurationDays: 7,
  orders: [],
};
const baseProps = {
  listingId: 1,
  active: true,
  placementActive: false,
  placementUntil: null,
  placementPausedAt: null,
  isAdminPlacement: false,
  now,
  offer,
  onChanged: () => {},
  onOpenWallet: () => {},
};

test("purchase button displays configured duration", () => {
  const html = renderToStaticMarkup(<PaidServiceControl {...baseProps} />);
  assert.match(html, /Разместить в рекламном блоке на 7 дней — 10\.00 USD/);
});

test("active placement shows a timer, including when paused or sales are disabled", () => {
  const placementUntil = "2030-01-08T00:00:00.000Z";
  const html = renderToStaticMarkup(<PaidServiceControl {...baseProps} placementActive placementUntil={placementUntil} offer={{ ...offer, enabled: false }} />);
  assert.match(html, /Размещение: 7 д\. 00:00:00/);
  assert.doesNotMatch(html, /безвозмездно/);
  assert.doesNotMatch(html, /Разместить в рекламном блоке на/);
  const paused = renderToStaticMarkup(
    <PaidServiceControl {...baseProps} active={false} placementActive placementUntil={placementUntil} placementPausedAt="2030-01-03T00:00:00.000Z" now={now + 30 * 86400_000} />,
  );
  assert.match(paused, /Размещение: 5 д\. 00:00:00 \(пауза\)/);
});

test("manual admin placement does not show a fictitious countdown", () => {
  const html = renderToStaticMarkup(<PaidServiceControl {...baseProps} placementActive isAdminPlacement />);
  assert.match(html, /Размещено администратором безвозмездно/);
  assert.doesNotMatch(html, /0 д\. 00:00:00/);
});

test("wallet top-up link opens the wallet in place instead of navigating away", () => {
  const html = renderToStaticMarkup(<PaidServiceControl {...baseProps} />);
  assert.match(html, /<button[^>]*>Пополнить кошелёк<\/button>/);
  assert.doesNotMatch(html, /href="\/profile#wallet"/);
});

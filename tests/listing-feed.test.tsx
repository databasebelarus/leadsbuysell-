import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { ListingFeed } from "../src/components/ListingFeed";

test("the listing feed selects the requested initial type", () => {
  for (const [type, label] of [["buy", "Куплю"], ["sell", "Продам"], ["", "Все"]] as const) {
    const html = renderToStaticMarkup(
      <ListingFeed categories={[]} initialType={type} initialListings={[]} initialHasMore={false} />,
    );
    assert.match(html, new RegExp(`<button[^>]*class="[^"]*btn-primary[^"]*"[^>]*>${label}</button>`));
  }
});

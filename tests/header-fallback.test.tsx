import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { HeaderFallback } from "../src/components/HeaderFallback";

test("the header fallback renders visible public navigation without JavaScript", () => {
  const html = renderToStaticMarkup(<HeaderFallback />);

  assert.match(html, /<header\b/);
  assert.match(html, /<nav\b(?![^>]*\bhidden\b)/);
  for (const [href, label] of [["/", "Главная"], ["/catalog", "Каталог"], ["/blog", "Блог"]]) {
    assert.match(html, new RegExp(`<a\\b[^>]*href="${href}"[^>]*>${label}</a>`));
  }
});

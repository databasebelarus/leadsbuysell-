import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { LegalContactEmail } from "../src/components/LegalContactEmail";

test("legal contact email is not exposed in initial HTML", () => {
  const html = renderToStaticMarkup(<LegalContactEmail />);

  assert.match(html, /Показать email/);
  assert.doesNotMatch(html, /leadsbuyseller@gmail\.com/i);
  assert.doesNotMatch(html, /mailto:/i);
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { formatBlogTitle } from "../src/lib/blog";
import { BLOG_PAGE_SIZE, CATEGORY_PAGE_SIZE, isPageOutOfRange, parsePage } from "../src/lib/pagination";

test("blog titles add the brand once, including custom titles", () => {
  assert.equal(formatBlogTitle(null, "Статья"), "Статья | Блог LeadsBuySell");
  assert.equal(formatBlogTitle("Заголовок | Блог LeadsBuySell", "Статья"), "Заголовок | Блог LeadsBuySell");
  assert.equal(formatBlogTitle("Заголовок", "Статья"), "Заголовок | Блог LeadsBuySell");
});

test("pagination preserves first-page defaults and rejects pages beyond the results", () => {
  assert.equal(parsePage(["2", "3"]), 2);
  assert.equal(parsePage("invalid"), 1);
  assert.equal(parsePage("0"), 1);
  assert.equal(isPageOutOfRange(1, 0, BLOG_PAGE_SIZE), false);
  assert.equal(isPageOutOfRange(2, 9, BLOG_PAGE_SIZE), true);
  assert.equal(isPageOutOfRange(2, 13, CATEGORY_PAGE_SIZE), false);
  assert.equal(isPageOutOfRange(3, 13, CATEGORY_PAGE_SIZE), true);
});

import { SITE_URL } from "@/lib/site";

const INDEXNOW_ENDPOINT = "https://api.indexnow.org/indexnow";
const INDEXNOW_KEY_LOCATION = new URL("/indexnow-key", SITE_URL).toString();
const MAX_URLS_PER_REQUEST = 10_000;

export function notifyListingIndexNow(
  listingId: number,
  categorySlugs: string[],
) {
  return notifyIndexNow([
    "/",
    "/catalog",
    `/listings/${listingId}`,
    ...categorySlugs.map((slug) => `/categories/${encodeURIComponent(slug)}`),
  ]);
}

export function notifyBlogIndexNow(slug: string) {
  const paths = [`/blog/${encodeURIComponent(slug)}`, "/blog"];
  console.info("Submitting blog URLs to IndexNow", paths);
  return notifyIndexNow(paths);
}

export async function notifyIndexNow(paths: string[]) {
  const key = process.env.INDEXNOW_KEY;
  if (!key) {
    console.error("IndexNow notification skipped: INDEXNOW_KEY is not configured");
    return;
  }
  if (!/^[a-zA-Z0-9-]{8,128}$/.test(key)) {
    console.error("IndexNow notification skipped: INDEXNOW_KEY has an invalid format");
    return;
  }

  const host = new URL(SITE_URL).host;
  const urls = [...new Set(paths.map((path) => new URL(path, SITE_URL)))];
  if (urls.some((url) => url.host !== host || url.protocol !== "https:")) {
    console.error("IndexNow notification skipped: URL is outside the configured host");
    return;
  }

  for (let offset = 0; offset < urls.length; offset += MAX_URLS_PER_REQUEST) {
    const urlList = urls
      .slice(offset, offset + MAX_URLS_PER_REQUEST)
      .map((url) => url.toString());

    try {
      const response = await fetch(INDEXNOW_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({
          host,
          key,
          keyLocation: INDEXNOW_KEY_LOCATION,
          urlList,
        }),
        signal: AbortSignal.timeout(5_000),
      });

      if (!response.ok) {
        console.error(
          `IndexNow notification failed with HTTP ${response.status}`,
        );
      }
    } catch (error) {
      console.error("IndexNow notification request failed", error);
    }
  }
}

import tls from "node:tls";

const BASE = process.env.MCP_SEO_BASE_URL ?? "https://leadsbuysell.ru";
const BASE_HOST = new URL(BASE).hostname;
const ALLOWED_HOSTS = new Set([BASE_HOST, `www.${BASE_HOST}`]);
const USER_AGENT = "LeadsBuySell-SEO-Audit/1.0";
const MAX_REDIRECTS = 5;
const MAX_BYTES = 5 * 1024 * 1024;
const SLOW_MS = 1500;

export function resolveUrl(input) {
  const value = typeof input === "string" && input.trim() ? input.trim() : "/";
  if (value.length > 300) throw new Error("URL слишком длинный");
  const url = value.startsWith("/") && !value.startsWith("//") ? new URL(value, BASE) : new URL(value);
  if (!["http:", "https:"].includes(url.protocol) || !ALLOWED_HOSTS.has(url.hostname)) {
    throw new Error(`Разрешены только адреса ${BASE_HOST}`);
  }
  url.protocol = "https:";
  url.hostname = BASE_HOST;
  url.port = "";
  url.hash = "";
  return url.toString();
}

async function fetchPage(startUrl, { method = "GET" } = {}) {
  const chain = [];
  let current = startUrl;
  const started = Date.now();

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const response = await fetch(current, {
      method,
      redirect: "manual",
      headers: { "User-Agent": USER_AGENT, Accept: "text/html,application/xml,text/plain,*/*" },
      signal: AbortSignal.timeout(10_000),
    });
    chain.push({ url: current, status: response.status });

    const location = response.headers.get("location");
    if (response.status >= 300 && response.status < 400 && location) {
      const next = new URL(location, current);
      if (!ALLOWED_HOSTS.has(next.hostname)) {
        return { chain, status: response.status, headers: response.headers, body: "", ms: Date.now() - started, finalUrl: next.toString(), external: true };
      }
      next.hash = "";
      current = next.toString();
      continue;
    }

    let body = "";
    if (method === "GET") {
      const buffer = Buffer.from(await response.arrayBuffer());
      body = buffer.subarray(0, MAX_BYTES).toString("utf8");
    }
    return { chain, status: response.status, headers: response.headers, body, ms: Date.now() - started, finalUrl: current, external: false };
  }
  return { chain, status: 0, headers: new Headers(), body: "", ms: Date.now() - started, finalUrl: current, tooManyRedirects: true };
}

function decode(text) {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function stripTags(text) {
  return decode(text.replace(/<[^>]*>/g, " "));
}

function attr(tag, name) {
  const match = tag.match(new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, "i"));
  return match ? decode(match[2] ?? match[3] ?? "") : null;
}

function parseHtml(html, pageUrl) {
  const metas = [...html.matchAll(/<meta\b[^>]*>/gi)].map((m) => m[0]);
  const metaByName = (name) => {
    const tag = metas.find((t) => attr(t, "name")?.toLowerCase() === name || attr(t, "property")?.toLowerCase() === name);
    return tag ? attr(tag, "content") : null;
  };
  const links = [...html.matchAll(/<link\b[^>]*>/gi)].map((m) => m[0]);
  const canonicalTag = links.find((t) => attr(t, "rel")?.toLowerCase().split(/\s+/).includes("canonical"));
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const h1s = [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)].map((m) => stripTags(m[1]));
  const h2Count = [...html.matchAll(/<h2\b/gi)].length;

  const jsonLdTypes = [];
  for (const match of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const data = JSON.parse(match[1]);
      for (const item of Array.isArray(data) ? data : [data]) {
        const type = item?.["@type"];
        if (type) jsonLdTypes.push(Array.isArray(type) ? type.join("/") : String(type));
      }
    } catch {
      jsonLdTypes.push("(битый JSON-LD)");
    }
  }

  const images = [...html.matchAll(/<img\b[^>]*>/gi)].map((m) => m[0]);
  const imagesWithoutAlt = images.filter((tag) => !attr(tag, "alt")).length;

  const internal = new Set();
  let externalCount = 0;
  for (const match of html.matchAll(/<a\b[^>]*href\s*=\s*("([^"]*)"|'([^']*)')/gi)) {
    const href = decode(match[2] ?? match[3] ?? "");
    if (!href || /^(#|mailto:|tel:|javascript:)/i.test(href)) continue;
    try {
      const target = new URL(href, pageUrl);
      if (ALLOWED_HOSTS.has(target.hostname)) {
        target.hash = "";
        internal.add(target.toString());
      } else {
        externalCount += 1;
      }
    } catch {
      // некорректные ссылки пропускаем
    }
  }

  return {
    title: titleMatch ? stripTags(titleMatch[1]) : null,
    description: metaByName("description"),
    robotsMeta: metaByName("robots"),
    canonical: canonicalTag ? attr(canonicalTag, "href") : null,
    lang: (html.match(/<html\b[^>]*\blang\s*=\s*["']([^"']+)["']/i) ?? [])[1] ?? null,
    h1s,
    h2Count,
    og: { title: metaByName("og:title"), description: metaByName("og:description"), image: metaByName("og:image") },
    twitterCard: metaByName("twitter:card"),
    hreflang: links.filter((t) => attr(t, "hreflang")).length,
    jsonLdTypes,
    imageCount: images.length,
    imagesWithoutAlt,
    internalLinks: [...internal],
    externalCount,
    textLength: stripTags(html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")).length,
  };
}

function isNoindex(parsed, headers) {
  return /noindex/i.test(parsed.robotsMeta ?? "") || /noindex/i.test(headers.get("x-robots-tag") ?? "");
}

function sameUrl(a, b) {
  try {
    const x = new URL(a);
    const y = new URL(b);
    return x.hostname === y.hostname && x.pathname.replace(/\/$/, "") === y.pathname.replace(/\/$/, "") && x.search === y.search;
  } catch {
    return false;
  }
}

async function mapLimit(items, limit, task) {
  const results = new Array(items.length);
  let index = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (index < items.length) {
      const current = index;
      index += 1;
      results[current] = await task(items[current]);
    }
  });
  await Promise.all(workers);
  return results;
}

function text(lines, isError = false) {
  const joined = lines.join("\n");
  const value = joined.length > 9000 ? `${joined.slice(0, 9000)}\n…(обрезано)` : joined;
  return { content: [{ type: "text", text: value }], ...(isError ? { isError: true } : {}) };
}

export async function pageAudit(args) {
  const url = resolveUrl(args?.url);
  const page = await fetchPage(url);
  const lines = [`Страница: ${url}`];

  if (page.chain.length > 1) {
    lines.push(`Редиректы: ${page.chain.map((hop) => `${hop.status} ${hop.url}`).join(" → ")}${page.external ? " (ушли на другой домен)" : ""}`);
  }
  lines.push(`HTTP: ${page.status}, ${page.ms} мс, финальный адрес: ${page.finalUrl}`);
  if (page.tooManyRedirects) lines.push("Слишком много редиректов");

  const contentType = page.headers.get("content-type") ?? "";
  if (!contentType.includes("html") || !page.body) {
    lines.push(`Тип содержимого: ${contentType || "неизвестно"} (HTML не разбирается)`);
    return text(lines, page.status >= 400);
  }

  const p = parseHtml(page.body, page.finalUrl);
  const len = (value) => (value ? ` (${value.length} симв.)` : "");
  lines.push(`Title: ${p.title ?? "ОТСУТСТВУЕТ"}${len(p.title)}`);
  lines.push(`Description: ${p.description ?? "ОТСУТСТВУЕТ"}${len(p.description)}`);
  lines.push(`H1: ${p.h1s.length ? p.h1s.join(" | ") : "ОТСУТСТВУЕТ"} (всего ${p.h1s.length}), H2: ${p.h2Count}`);
  lines.push(`Canonical: ${p.canonical ?? "нет"}${p.canonical && !sameUrl(p.canonical, page.finalUrl) ? " (отличается от адреса страницы)" : ""}`);
  lines.push(`Индексация: ${isNoindex(p, page.headers) ? "ЗАКРЫТА noindex" : "разрешена"}${p.robotsMeta ? `, meta robots: ${p.robotsMeta}` : ""}`);
  lines.push(`Язык: ${p.lang ?? "не указан"}, hreflang: ${p.hreflang}`);
  lines.push(`Open Graph: title ${p.og.title ? "есть" : "нет"}, description ${p.og.description ? "есть" : "нет"}, image ${p.og.image ? "есть" : "нет"}; twitter:card ${p.twitterCard ?? "нет"}`);
  lines.push(`Микроразметка JSON-LD: ${p.jsonLdTypes.length ? p.jsonLdTypes.join(", ") : "нет"}`);
  lines.push(`Картинки: ${p.imageCount}, без alt: ${p.imagesWithoutAlt}`);
  lines.push(`Ссылки: внутренних ${p.internalLinks.length}, внешних ${p.externalCount}`);
  lines.push(`Объём текста: ~${p.textLength} симв., размер HTML: ${Math.round(Buffer.byteLength(page.body) / 1024)} КБ`);

  const problems = [];
  if (!p.title) problems.push("нет title");
  else if (p.title.length < 20 || p.title.length > 70) problems.push("длина title вне 20–70");
  if (!p.description) problems.push("нет description");
  else if (p.description.length < 70 || p.description.length > 170) problems.push("длина description вне 70–170");
  if (p.h1s.length !== 1) problems.push(`H1 должно быть одно, сейчас ${p.h1s.length}`);
  if (!p.canonical) problems.push("нет canonical");
  if (page.ms > SLOW_MS) problems.push(`медленный ответ ${page.ms} мс`);
  lines.push(problems.length ? `Замечания: ${problems.join("; ")}` : "Замечаний нет");
  return text(lines, page.status >= 400);
}

async function collectSitemapUrls() {
  const root = await fetchPage(`${BASE}/sitemap.xml`);
  if (root.status !== 200) return { status: root.status, urls: [], sitemaps: 0 };

  const locs = (xml) => [...xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/gi)].map((m) => decode(m[1]));
  let sitemaps = 1;
  let urls = [];
  if (/<sitemapindex/i.test(root.body)) {
    const children = locs(root.body).slice(0, 10);
    sitemaps += children.length;
    for (const child of children) {
      try {
        const page = await fetchPage(resolveUrl(child));
        if (page.status === 200) urls.push(...locs(page.body));
      } catch {
        // чужие или битые карты пропускаем
      }
    }
  } else {
    urls = locs(root.body);
  }

  const allowed = [];
  for (const raw of urls) {
    try {
      allowed.push(resolveUrl(raw));
    } catch {
      // адреса вне сайта не проверяем
    }
  }
  return { status: 200, urls: [...new Set(allowed)], sitemaps };
}

export async function robotsSitemapCheck() {
  const lines = [];
  const robots = await fetchPage(`${BASE}/robots.txt`);
  lines.push(`robots.txt: HTTP ${robots.status}`);
  if (robots.status === 200) {
    const body = robots.body.trim();
    lines.push(body.length > 1500 ? `${body.slice(0, 1500)}\n…(обрезано)` : body);
    const disallowAll = /User-agent:\s*\*[\s\S]*?Disallow:\s*\/\s*$/im.test(body);
    if (disallowAll) lines.push("ВНИМАНИЕ: похоже, весь сайт закрыт от индексации (Disallow: /)");
    if (!/^sitemap:/im.test(body)) lines.push("В robots.txt не указан Sitemap");
  }

  const sitemap = await collectSitemapUrls();
  lines.push(`sitemap.xml: HTTP ${sitemap.status}, карт: ${sitemap.sitemaps}, адресов: ${sitemap.urls.length}`);
  if (sitemap.urls.length) {
    const sample = sitemap.urls.slice(0, 20);
    const results = await mapLimit(sample, 4, async (url) => {
      try {
        const page = await fetchPage(url, { method: "HEAD" });
        return { url, status: page.status, redirected: page.chain.length > 1 };
      } catch {
        return { url, status: 0, redirected: false };
      }
    });
    const bad = results.filter((r) => r.status !== 200);
    lines.push(`Выборка из ${sample.length} адресов: не 200 — ${bad.length}`);
    for (const item of bad.slice(0, 10)) lines.push(`  ${item.status || "ошибка"}${item.redirected ? " (редирект)" : ""} ${item.url}`);
  }
  return text(lines);
}

export async function siteCrawl(args) {
  const requested = Number.isInteger(args?.limit) ? args.limit : 30;
  const limit = Math.min(Math.max(requested, 1), 100);
  const sitemap = await collectSitemapUrls();
  const urls = (sitemap.urls.length ? sitemap.urls : [`${BASE}/`]).slice(0, limit);

  const pages = await mapLimit(urls, 4, async (url) => {
    try {
      const page = await fetchPage(url);
      const isHtml = (page.headers.get("content-type") ?? "").includes("html");
      const parsed = isHtml && page.body ? parseHtml(page.body, page.finalUrl) : null;
      return { url, page, parsed };
    } catch {
      return { url, page: null, parsed: null };
    }
  });

  const issues = new Map();
  const add = (kind, item) => {
    if (!issues.has(kind)) issues.set(kind, []);
    issues.get(kind).push(item);
  };
  const titles = new Map();
  const descriptions = new Map();

  for (const { url, page, parsed } of pages) {
    if (!page) {
      add("Ошибка запроса", url);
      continue;
    }
    if (page.status !== 200) add(`HTTP ${page.status}`, url);
    if (page.chain.length > 1) add("Адрес из sitemap редиректит", url);
    if (page.ms > SLOW_MS) add(`Медленный ответ (>${SLOW_MS} мс)`, `${url} — ${page.ms} мс`);
    if (!parsed) continue;
    if (isNoindex(parsed, page.headers)) add("Закрыта от индексации (noindex)", url);
    if (!parsed.title) add("Нет title", url);
    else {
      if (parsed.title.length < 20 || parsed.title.length > 70) add("Длина title вне 20–70", `${url} — ${parsed.title.length}`);
      titles.set(parsed.title, [...(titles.get(parsed.title) ?? []), url]);
    }
    if (!parsed.description) add("Нет description", url);
    else descriptions.set(parsed.description, [...(descriptions.get(parsed.description) ?? []), url]);
    if (parsed.h1s.length !== 1) add("H1 не одно", `${url} — ${parsed.h1s.length}`);
    if (!parsed.canonical) add("Нет canonical", url);
    else if (!sameUrl(parsed.canonical, page.finalUrl)) add("Canonical отличается от адреса", url);
    if (parsed.imagesWithoutAlt > 0) add("Картинки без alt", `${url} — ${parsed.imagesWithoutAlt}`);
  }
  for (const [title, list] of titles) if (list.length > 1) add("Дубль title", `«${title}»: ${list.length} стр.`);
  for (const [description, list] of descriptions) if (list.length > 1) add("Дубль description", `«${description.slice(0, 60)}…»: ${list.length} стр.`);

  const ok = pages.filter((p) => p.page?.status === 200).length;
  const lines = [`Проверено страниц: ${pages.length} из ${sitemap.urls.length || 1} (лимит ${limit}), с ответом 200: ${ok}`];
  if (issues.size === 0) lines.push("Замечаний не найдено");
  for (const [kind, list] of issues) {
    lines.push(`\n${kind}: ${list.length}`);
    for (const item of list.slice(0, 8)) lines.push(`  ${item}`);
    if (list.length > 8) lines.push(`  …ещё ${list.length - 8}`);
  }
  return text(lines);
}

export async function checkLinks(args) {
  const url = resolveUrl(args?.url);
  const page = await fetchPage(url);
  if (page.status !== 200 || !page.body) return text([`Страница ${url}: HTTP ${page.status}`], true);

  const links = parseHtml(page.body, page.finalUrl).internalLinks.slice(0, 60);
  const results = await mapLimit(links, 4, async (link) => {
    try {
      const result = await fetchPage(link, { method: "HEAD" });
      return { link, status: result.status, redirected: result.chain.length > 1 };
    } catch {
      return { link, status: 0, redirected: false };
    }
  });
  const broken = results.filter((r) => r.status === 0 || r.status >= 400);
  const redirected = results.filter((r) => r.redirected && r.status < 400);

  const lines = [`Страница: ${url}`, `Внутренних ссылок проверено: ${results.length}, битых: ${broken.length}, с редиректом: ${redirected.length}`];
  for (const item of broken.slice(0, 15)) lines.push(`  ${item.status || "ошибка"} ${item.link}`);
  for (const item of redirected.slice(0, 10)) lines.push(`  редирект ${item.link}`);
  return text(lines, broken.length > 0);
}

function certificateInfo() {
  return new Promise((resolve, reject) => {
    const socket = tls.connect({ host: BASE_HOST, port: 443, servername: BASE_HOST, timeout: 8000 }, () => {
      const cert = socket.getPeerCertificate();
      socket.end();
      resolve(cert);
    });
    socket.on("timeout", () => {
      socket.destroy();
      reject(new Error("timeout"));
    });
    socket.on("error", reject);
  });
}

export async function sslAndHeaders() {
  const lines = [];
  try {
    const cert = await certificateInfo();
    const daysLeft = Math.floor((new Date(cert.valid_to).getTime() - Date.now()) / 86_400_000);
    lines.push(`SSL-сертификат ${BASE_HOST}: действует до ${cert.valid_to}, осталось ${daysLeft} дн.${daysLeft < 14 ? " — ПОРА ПРОДЛЕВАТЬ" : ""}`);
  } catch {
    lines.push("Не удалось прочитать SSL-сертификат");
  }

  const page = await fetchPage(`${BASE}/`);
  const header = (name) => page.headers.get(name);
  lines.push(`Главная: HTTP ${page.status}, ${page.ms} мс`);
  for (const name of ["strict-transport-security", "content-security-policy", "x-content-type-options", "x-frame-options", "referrer-policy", "permissions-policy", "cache-control", "content-encoding"]) {
    const value = header(name);
    lines.push(`${name}: ${value ? value.slice(0, 120) : "нет"}`);
  }

  const http = await fetch(`http://${BASE_HOST}/`, { redirect: "manual", signal: AbortSignal.timeout(8000) }).catch(() => null);
  lines.push(`http → https: ${http ? `${http.status} ${http.headers.get("location") ?? ""}` : "не удалось проверить"}`);
  const www = await fetch(`https://www.${BASE_HOST}/`, { redirect: "manual", signal: AbortSignal.timeout(8000) }).catch(() => null);
  lines.push(`www → без www: ${www ? `${www.status} ${www.headers.get("location") ?? ""}` : "не удалось проверить"}`);
  return text(lines);
}

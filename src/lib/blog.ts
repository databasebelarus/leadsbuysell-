import MarkdownIt from "markdown-it";
import sanitizeHtml from "sanitize-html";

const markdown = new MarkdownIt({
  html: false,
  linkify: true,
  typographer: true,
});

export function formatBlogTitle(metaTitle: string | null, title: string) {
  const baseTitle = (metaTitle || title).trim();
  const suffix = " | Блог LeadsBuySell";
  return baseTitle.toLowerCase().endsWith(suffix.toLowerCase())
    ? baseTitle
    : `${baseTitle}${suffix}`;
}

const sanitizeOptions: sanitizeHtml.IOptions = {
  allowedTags: [
    "p",
    "br",
    "hr",
    "h2",
    "h3",
    "h4",
    "strong",
    "em",
    "b",
    "i",
    "a",
    "ul",
    "ol",
    "li",
    "blockquote",
    "table",
    "thead",
    "tbody",
    "tr",
    "th",
    "td",
    "code",
    "pre",
  ],
  allowedAttributes: {
    a: ["href", "title"],
    th: ["colspan", "rowspan"],
    td: ["colspan", "rowspan"],
  },
  allowedSchemes: ["http", "https", "mailto"],
  allowProtocolRelative: false,
};

function cleanHtml(html: string) {
  return sanitizeHtml(html, sanitizeOptions);
}

export function renderBlogMarkdown(source: string) {
  return cleanHtml(markdown.render(source));
}

export function splitBlogMarkdown(source: string) {
  const tokens = markdown.parse(source, {});
  const splitCandidates = tokens.flatMap((token, index) =>
    token.nesting === -1 && token.level === 0 ? [index + 1] : [],
  );
  if (!splitCandidates.length) {
    return [renderBlogMarkdown(source), ""] as const;
  }

  const midpoint = tokens.length / 2;
  const splitIndex = splitCandidates.reduce((best, candidate) =>
    Math.abs(candidate - midpoint) < Math.abs(best - midpoint)
      ? candidate
      : best,
  );
  const firstHtml = markdown.renderer.render(
    tokens.slice(0, splitIndex),
    markdown.options,
    {},
  );
  const secondHtml = markdown.renderer.render(
    tokens.slice(splitIndex),
    markdown.options,
    {},
  );

  return [cleanHtml(firstHtml), cleanHtml(secondHtml)] as const;
}

export function calculateReadingTime(source: string) {
  const wordCount = source.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(wordCount / 200));
}

export type BlogFaqItem = {
  question: string;
  answer: string;
};

export function parseBlogFaq(value: unknown): BlogFaqItem[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (item): item is BlogFaqItem =>
      typeof item === "object" &&
      item !== null &&
      "question" in item &&
      "answer" in item &&
      typeof item.question === "string" &&
      typeof item.answer === "string",
  );
}

export function safeJsonLd(value: unknown) {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

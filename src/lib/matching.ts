import type { Listing } from "@/generated/prisma/client";
import { parseLocations } from "./locations";

type Matchable = Pick<
  Listing,
  "id" | "categoryId" | "title" | "description" | "locations" | "createdAt"
>;

function tokenize(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s-]/gu, " ")
      .split(/\s+/)
      .filter((w) => w.length > 2),
  );
}

export function scoreSimilarBuy(sell: Matchable, buy: Matchable): number {
  let score = 0;

  if (sell.categoryId === buy.categoryId) score += 50;

  const sellLocs = new Set(parseLocations(sell.locations).map((l) => l.toLowerCase()));
  const buyLocs = parseLocations(buy.locations).map((l) => l.toLowerCase());
  const locHits = buyLocs.filter((l) => sellLocs.has(l)).length;
  score += locHits * 20;

  const sellTokens = tokenize(`${sell.title} ${sell.description}`);
  const buyTokens = tokenize(`${buy.title} ${buy.description}`);
  let keywordHits = 0;
  for (const token of buyTokens) {
    if (sellTokens.has(token)) keywordHits += 1;
  }
  score += Math.min(keywordHits, 15) * 3;

  const ageDays =
    (Date.now() - new Date(buy.createdAt).getTime()) / (1000 * 60 * 60 * 24);
  score += Math.max(0, 10 - ageDays);

  return score;
}

export function pickSimilarBuys<T extends Matchable>(
  sell: Matchable,
  candidates: T[],
  limit = 5,
): T[] {
  return [...candidates]
    .filter((c) => c.id !== sell.id)
    .map((c) => ({ item: c, score: scoreSimilarBuy(sell, c) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.item);
}

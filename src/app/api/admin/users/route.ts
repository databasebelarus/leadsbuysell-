import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 100;
const ONLINE_WINDOW_MS = 5 * 60 * 1000;

export async function GET(request: Request) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { searchParams } = new URL(request.url);
  const requestedLimit = Number(searchParams.get("limit") ?? DEFAULT_LIMIT);
  const requestedOffset = Number(searchParams.get("offset") ?? 0);
  const limit =
    Number.isInteger(requestedLimit) && requestedLimit > 0
      ? Math.min(requestedLimit, MAX_LIMIT)
      : DEFAULT_LIMIT;
  const offset =
    Number.isSafeInteger(requestedOffset) && requestedOffset >= 0
      ? requestedOffset
      : 0;
  const search = searchParams.get("search")?.trim().slice(0, 100) ?? "";
  const where = {
    role: "user" as const,
    ...(search
      ? {
          OR: [
            { name: { contains: search } },
            { email: { contains: search } },
          ],
        }
      : {}),
  };

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: offset,
      take: limit,
      select: {
        id: true,
        name: true,
        email: true,
        isBlocked: true,
        createdAt: true,
        emailVerifiedAt: true,
        lastLoginAt: true,
        lastLoginIp: true,
        lastLoginCountry: true,
        lastActiveAt: true,
        _count: { select: { listings: true } },
      },
    }),
    prisma.user.count({ where }),
  ]);
  const votes = await prisma.sellerVote.groupBy({
    by: ["sellerId", "positive"],
    where: { sellerId: { in: users.map((user) => user.id) } },
    _count: { _all: true },
  });
  const ratings = new Map<number, { positive: number; negative: number }>();
  for (const vote of votes) {
    const rating = ratings.get(vote.sellerId) ?? { positive: 0, negative: 0 };
    if (vote.positive) rating.positive = vote._count._all;
    else rating.negative = vote._count._all;
    ratings.set(vote.sellerId, rating);
  }
  const onlineAfter = Date.now() - ONLINE_WINDOW_MS;
  const usersWithPresence = users.map(({ lastActiveAt, ...account }) => ({
    ...account,
    isOnline: lastActiveAt !== null && lastActiveAt.getTime() >= onlineAfter,
    rating: ratings.get(account.id) ?? { positive: 0, negative: 0 },
  }));

  return NextResponse.json(
    { users: usersWithPresence, total, limit, offset },
    { headers: { "Cache-Control": "no-store" } },
  );
}

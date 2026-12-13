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
        _count: {
          select: {
            listings: true,
            reportsFiled: true,
            reportsReceived: true,
          },
        },
      },
    }),
    prisma.user.count({ where }),
  ]);
  const onlineAfter = Date.now() - ONLINE_WINDOW_MS;
  const usersWithPresence = users.map(({ lastActiveAt, ...account }) => ({
    ...account,
    isOnline: lastActiveAt !== null && lastActiveAt.getTime() >= onlineAfter,
  }));

  return NextResponse.json(
    { users: usersWithPresence, total, limit, offset },
    { headers: { "Cache-Control": "no-store" } },
  );
}

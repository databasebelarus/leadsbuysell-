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
  const sortParam = searchParams.get("sort") ?? "created";
  const directionParam = searchParams.get("direction") ?? "desc";
  const sort =
    sortParam === "name" ||
    sortParam === "online" ||
    sortParam === "lastLogin" ||
    sortParam === "reports" ||
    sortParam === "created" ||
    sortParam === "listings"
      ? sortParam
      : "created";
  const direction = directionParam === "asc" ? "asc" : "desc";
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
      orderBy: sort === "created"
        ? { createdAt: direction === "asc" ? "asc" : "desc" }
        : { id: "asc" },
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
        wallet: { select: { balanceMinor: true } },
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
  const usersWithPresence = users.map(({ lastActiveAt, wallet, ...account }) => ({
    ...account,
    balanceMinor: wallet?.balanceMinor ?? 0,
    isOnline: lastActiveAt !== null && lastActiveAt.getTime() >= onlineAfter,
  }));
  const sortMultiplier = direction === "asc" ? 1 : -1;
  usersWithPresence.sort((left, right) => {
    if (sort === "name") {
      return left.name.localeCompare(right.name, "ru") * sortMultiplier;
    }
    if (sort === "online") {
      return (Number(left.isOnline) - Number(right.isOnline)) * sortMultiplier;
    }
    if (sort === "lastLogin") {
      const leftTime = left.lastLoginAt?.getTime() ?? 0;
      const rightTime = right.lastLoginAt?.getTime() ?? 0;
      return (leftTime - rightTime) * sortMultiplier;
    }
    if (sort === "reports") {
      const leftReports =
        left._count.reportsFiled + left._count.reportsReceived;
      const rightReports =
        right._count.reportsFiled + right._count.reportsReceived;
      return (leftReports - rightReports) * sortMultiplier;
    }
    if (sort === "listings") {
      return (left._count.listings - right._count.listings) * sortMultiplier;
    }
    return 0;
  });
  const pagedUsers = usersWithPresence.slice(offset, offset + limit);

  return NextResponse.json(
    { users: pagedUsers, total, limit, offset },
    { headers: { "Cache-Control": "no-store" } },
  );
}

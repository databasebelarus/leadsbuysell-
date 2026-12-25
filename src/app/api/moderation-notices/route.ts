import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export type ModerationNoticeItem = {
  id: number;
  title: string;
  status: "approved" | "rejected";
  rejectionReason: string | null;
  moderatedAt: string;
};

/**
 * Решения модерации по объявлениям пользователя с прошлого просмотра кабинета:
 * сколько одобрено и отклонено плюс список для меню у колокольчика.
 */
export async function GET() {
  const { user, error } = await requireUser();
  if (error) return error;

  const account = await prisma.user.findUnique({
    where: { id: user!.id },
    select: { moderationSeenAt: true },
  });
  const seenAt = account?.moderationSeenAt ?? null;
  const where = {
    userId: user!.id,
    moderatedAt: seenAt ? { gt: seenAt } : { not: null },
    deletedAt: null,
    status: { in: ["approved", "rejected"] as ("approved" | "rejected")[] },
  };

  const [listings, approved, rejected] = await Promise.all([
    prisma.listing.findMany({
      where,
      select: {
        id: true,
        title: true,
        status: true,
        rejectionReason: true,
        moderatedAt: true,
      },
      orderBy: [{ moderatedAt: "desc" }, { id: "desc" }],
      take: 20,
    }),
    prisma.listing.count({ where: { ...where, status: "approved" } }),
    prisma.listing.count({ where: { ...where, status: "rejected" } }),
  ]);

  const items: ModerationNoticeItem[] = listings.map((listing) => ({
    id: listing.id,
    title: listing.title,
    status: listing.status as "approved" | "rejected",
    rejectionReason: listing.rejectionReason,
    moderatedAt: listing.moderatedAt!.toISOString(),
  }));

  return NextResponse.json({ approved, rejected, items });
}

/** Отмечает решения модерации просмотренными. */
export async function POST() {
  const { user, error } = await requireUser();
  if (error) return error;

  await prisma.user.update({
    where: { id: user!.id },
    data: { moderationSeenAt: new Date() },
  });

  return NextResponse.json({ ok: true });
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, forbidden, requireUser, unauthorized } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const voteSchema = z.strictObject({ positive: z.boolean() });

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { user, error } = await requireUser();
  if (error) return error;
  if (!user) return unauthorized("Требуется авторизация");

  const { id } = await params;
  const listingId = Number(id);
  if (!Number.isSafeInteger(listingId) || listingId < 1) {
    return badRequest("Некорректный ID объявления");
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = voteSchema.safeParse(body);
  if (!parsed.success) return badRequest("Некорректная оценка");

  const listing = await prisma.listing.findUnique({
    where: { id: listingId },
    select: { userId: true, status: true, isPaused: true },
  });
  if (!listing || listing.status !== "approved" || listing.isPaused) {
    return NextResponse.json({ error: "Объявление недоступно" }, { status: 404 });
  }
  if (listing.userId === user.id) {
    return forbidden("Нельзя оценивать себя");
  }

  await prisma.sellerVote.upsert({
    where: { voterId_sellerId: { voterId: user.id, sellerId: listing.userId } },
    create: { voterId: user.id, sellerId: listing.userId, positive: parsed.data.positive },
    update: { positive: parsed.data.positive },
  });

  return NextResponse.json(
    { positive: parsed.data.positive },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

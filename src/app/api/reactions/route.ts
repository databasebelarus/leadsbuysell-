import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser, badRequest } from "@/lib/auth";
import { reactionSchema } from "@/lib/validations";

export async function GET(request: Request) {
  const { user, error } = await requireUser();
  if (error) return error;

  const { searchParams } = new URL(request.url);
  const scope = searchParams.get("scope") ?? "sent";

  if (scope === "received") {
    const reactions = await prisma.reaction.findMany({
      where: { targetUserId: user!.id, status: "approved" },
      orderBy: { createdAt: "desc" },
      include: {
        author: { select: { id: true, name: true } },
        listing: { select: { id: true, title: true, type: true } },
      },
    });
    return NextResponse.json({ reactions });
  }

  const reactions = await prisma.reaction.findMany({
    where: { authorId: user!.id },
    orderBy: { createdAt: "desc" },
    include: {
      targetUser: { select: { id: true, name: true, email: true } },
      listing: { select: { id: true, title: true, type: true } },
    },
  });
  return NextResponse.json({ reactions });
}

export async function POST(request: Request) {
  const { user, error } = await requireUser();
  if (error) return error;

  const body = await request.json().catch(() => null);
  const parsed = reactionSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest("Ошибка валидации", parsed.error.flatten());
  }

  if (parsed.data.targetUserId === user!.id) {
    return badRequest("Нельзя оставить реакцию самому себе");
  }

  const target = await prisma.user.findUnique({
    where: { id: parsed.data.targetUserId },
  });
  if (!target) return badRequest("Пользователь не найден");

  if (parsed.data.listingId) {
    const listing = await prisma.listing.findUnique({
      where: { id: parsed.data.listingId },
    });
    if (!listing) return badRequest("Объявление не найдено");
  }

  const reaction = await prisma.reaction.create({
    data: {
      authorId: user!.id,
      targetUserId: parsed.data.targetUserId,
      listingId: parsed.data.listingId ?? null,
      sentiment: parsed.data.sentiment,
      comment: parsed.data.comment,
      status: "pending",
    },
    include: {
      targetUser: { select: { id: true, name: true } },
      listing: { select: { id: true, title: true } },
    },
  });

  return NextResponse.json({ reaction }, { status: 201 });
}

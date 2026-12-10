import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { telegramChannelConfig, telegramPublishingEnabled } from "@/lib/telegram-listings";

const requestSchema = z.object({
  confirmation: z.object({
    status: z.enum(["sent", "uncertain"]),
    updatedAt: z.number().int().nonnegative(),
  }).strict().optional(),
}).strict();

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { error } = await requireAdmin();
  if (error) return error;

  const listingId = Number((await params).id);
  if (!Number.isSafeInteger(listingId) || listingId < 1 || listingId > 2147483647) {
    return badRequest("Некорректный ID объявления");
  }
  const body: unknown = await request.json().catch(() => null);
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) return badRequest("Некорректный запрос");

  if (!telegramChannelConfig()) {
    return NextResponse.json({ error: "Бот или канал Telegram не настроен" }, { status: 503 });
  }
  if (!(await telegramPublishingEnabled())) {
    return NextResponse.json({ error: "Отправка в Telegram выключена в админке" }, { status: 409 });
  }

  const listing = await prisma.listing.findUnique({
    where: { id: listingId },
    select: { status: true, isPaused: true },
  });
  if (!listing) return NextResponse.json({ error: "Объявление не найдено" }, { status: 404 });
  if (listing.status !== "approved" || listing.isPaused) {
    return NextResponse.json({ error: "Отправить можно только активное одобренное объявление" }, { status: 409 });
  }

  const post = await prisma.telegramListingPost.findUnique({
    where: { listingId },
    select: { status: true, updatedAt: true },
  });
  const confirmation = parsed.data.confirmation;
  if (confirmation && (
    !post || post.status !== confirmation.status || post.updatedAt.getTime() !== confirmation.updatedAt
  )) {
    return NextResponse.json({ error: "Состояние отправки изменилось. Нажмите кнопку ещё раз." }, { status: 409 });
  }
  if (post?.status === "pending" || post?.status === "sending") {
    return NextResponse.json({ error: "Объявление уже в очереди или отправляется" }, { status: 409 });
  }
  if (post && (post.status === "sent" || post.status === "uncertain") && !confirmation) {
    return NextResponse.json({
      code: "confirmation_required",
      confirmation: { status: post.status, updatedAt: post.updatedAt.getTime() },
    }, { status: 409 });
  }

  const queued = post
    ? await prisma.telegramListingPost.updateMany({
        where: {
          listingId,
          status: post.status,
          updatedAt: post.updatedAt,
          listing: { status: "approved", isPaused: false },
        },
        data: { status: "pending", nextAttemptAt: new Date(), messageId: null, errorCode: null },
      })
    : await prisma.telegramListingPost.createMany({
        data: [{ listingId }],
        skipDuplicates: true,
      });

  if (queued.count !== 1) {
    return NextResponse.json({ error: "Состояние объявления или очереди изменилось. Попробуйте ещё раз." }, { status: 409 });
  }
  return NextResponse.json({ queued: true }, { status: 202 });
}

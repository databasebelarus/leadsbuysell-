import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { lockModerationSetting, telegramModerationConfig } from "@/lib/telegram-moderation";

const settingsSchema = z.object({ enabled: z.boolean() });

export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;

  const settings = await prisma.telegramPublishingSettings.findUniqueOrThrow({
    where: { id: 1 },
    select: { moderationEnabled: true },
  });
  return NextResponse.json({ enabled: settings.moderationEnabled, configured: Boolean(telegramModerationConfig()) });
}

export async function PUT(request: Request) {
  const { error } = await requireAdmin();
  if (error) return error;

  const body: unknown = await request.json().catch(() => null);
  const parsed = settingsSchema.safeParse(body);
  if (!parsed.success) return badRequest("Проверьте настройку уведомлений", parsed.error.flatten());

  const enabled = await prisma.$transaction(async (transaction) => {
    await lockModerationSetting(transaction);
    const settings = await transaction.telegramPublishingSettings.update({
      where: { id: 1 },
      data: { moderationEnabled: parsed.data.enabled },
      select: { moderationEnabled: true },
    });
    if (!settings.moderationEnabled) {
      await transaction.telegramModerationNotification.deleteMany({
        where: { status: { in: ["pending", "sending"] } },
      });
    }
    return settings.moderationEnabled;
  });
  return NextResponse.json({ enabled });
}

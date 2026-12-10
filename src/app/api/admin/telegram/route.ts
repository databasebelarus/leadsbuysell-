import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { telegramChannelConfig, telegramPublishingEnabled } from "@/lib/telegram-listings";

const settingsSchema = z.object({ enabled: z.boolean() });

export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;

  return NextResponse.json({
    enabled: await telegramPublishingEnabled(),
    configured: Boolean(telegramChannelConfig()),
  });
}

export async function PUT(request: Request) {
  const { error } = await requireAdmin();
  if (error) return error;

  const body: unknown = await request.json().catch(() => null);
  const parsed = settingsSchema.safeParse(body);
  if (!parsed.success) return badRequest("Проверьте настройку Telegram", parsed.error.flatten());

  const settings = await prisma.telegramPublishingSettings.update({
    where: { id: 1 },
    data: { enabled: parsed.data.enabled },
    select: { enabled: true },
  });
  return NextResponse.json(settings);
}

import { prisma } from "./prisma";
import { sendTelegramListing } from "./telegram-listings";
import { SITE_URL } from "./site";
import type { Prisma } from "@/generated/prisma/client";

type ModerationConfig = { token: string; chatId: string };

export function telegramModerationConfig(): ModerationConfig | null {
  const chatId = process.env.TELEGRAM_MODERATION_CHAT_ID?.trim();
  if (!chatId) return null;
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token || !/^[1-9]\d*$/.test(chatId)) {
    console.error("Telegram moderation disabled: bot token and positive personal chat ID are required");
    return null;
  }
  return { token, chatId };
}

export async function lockModerationSetting(transaction: Prisma.TransactionClient) {
  const rows = await transaction.$queryRaw<{ state: string }[]>`
    SELECT CASE WHEN moderation_enabled = 1 THEN 'enabled' ELSE 'disabled' END AS state
    FROM telegram_publishing_settings WHERE id = 1 FOR UPDATE
  `;
  if (rows.length !== 1) throw new Error("Telegram publishing settings are missing");
  return rows[0].state === "enabled";
}

export async function enqueueModerationNotification(
  transaction: Prisma.TransactionClient,
  listingId: number,
  resubmitted: boolean,
) {
  if (!telegramModerationConfig() || !(await lockModerationSetting(transaction))) return;
  await transaction.telegramModerationNotification.create({ data: { listingId, resubmitted } });
}

export async function processTelegramModeration(config: ModerationConfig) {
  const pending = await prisma.$transaction(async (transaction) => {
    if (!(await lockModerationSetting(transaction))) return null;
    const notification = await transaction.telegramModerationNotification.findFirst({
      where: { status: "pending", nextAttemptAt: { lte: new Date() } },
      orderBy: [{ nextAttemptAt: "asc" }, { id: "asc" }],
      select: { id: true },
    });
    if (!notification) return null;
    const claimed = await transaction.telegramModerationNotification.updateMany({
      where: { id: notification.id, status: "pending", nextAttemptAt: { lte: new Date() } },
      data: { status: "sending", errorCode: null },
    });
    return claimed.count ? notification : null;
  });
  if (!pending) return;

  const notification = await prisma.telegramModerationNotification.findUnique({
    where: { id: pending.id },
    select: { id: true, resubmitted: true, listing: { select: { id: true, title: true } } },
  });
  if (!notification) return;
  const text = [
    notification.resubmitted ? "Объявление повторно отправлено на модерацию" : "Новое объявление на модерации",
    notification.listing.title,
    `ID: ${notification.listing.id}`,
    new URL("/admin", SITE_URL).toString(),
  ].join("\n");
  const result = await sendTelegramListing(config, text);
  if (result.status === "sent") {
    await prisma.telegramModerationNotification.updateMany({
      where: { id: notification.id, status: "sending" },
      data: { status: "sent", errorCode: null },
    });
  } else if (result.status === "retry") {
    const updated = await prisma.telegramModerationNotification.updateMany({
      where: { id: notification.id, status: "sending" },
      data: { status: "pending", nextAttemptAt: new Date(Date.now() + result.delaySeconds * 1000), errorCode: 429 },
    });
    if (updated.count) console.error(`Telegram moderation notification rate limited; retry in ${result.delaySeconds}s`);
  } else {
    await prisma.telegramModerationNotification.updateMany({
      where: { id: notification.id, status: "sending" },
      data: { status: result.status, errorCode: result.errorCode },
    });
    console.error(`Telegram moderation notification ${result.status}; code ${result.errorCode ?? "unknown"}`);
  }
}

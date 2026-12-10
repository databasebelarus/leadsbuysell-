import { z } from "zod";
import { parseLocations } from "./locations";
import { prisma } from "./prisma";
import { SITE_URL } from "./site";

type ChannelConfig = { token: string; chatId: string };
type ListingMessage = {
  id: number;
  type: "buy" | "sell";
  title: string;
  locations: unknown;
  category: { name: string };
};

const telegramResponse = z.object({
  ok: z.boolean(),
  result: z.object({ message_id: z.number().int().positive() }).optional(),
  error_code: z.number().int().optional(),
  parameters: z.object({ retry_after: z.number().int().positive().max(86400).optional() }).optional(),
});

export function telegramListingText(listing: ListingMessage) {
  const locations = Array.from(parseLocations(listing.locations).join(", ")).slice(0, 400).join("");
  return [
    listing.type === "buy" ? "Куплю лиды" : "Продам лиды",
    listing.title,
    `Категория: ${listing.category.name}`,
    `География: ${locations || "не указана"}`,
    "",
    new URL(`/listings/${listing.id}`, SITE_URL).toString(),
  ].join("\n");
}

type SendResult =
  | { status: "sent"; messageId: number }
  | { status: "retry"; delaySeconds: number; errorCode: number }
  | { status: "failed" | "uncertain"; errorCode: number | null };

export async function sendTelegramListing(
  config: ChannelConfig,
  text: string,
  send: typeof fetch = fetch,
): Promise<SendResult> {
  let response: Response;
  try {
    response = await send(`https://api.telegram.org/bot${config.token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: config.chatId, text }),
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    return { status: "uncertain", errorCode: null };
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    return { status: "uncertain", errorCode: response.status };
  }
  const parsed = telegramResponse.safeParse(payload);
  if (!parsed.success) return { status: "uncertain", errorCode: response.status };
  const data = parsed.data;
  if (response.ok && data.ok && data.result) {
    return { status: "sent", messageId: data.result.message_id };
  }
  if (response.status === 429 && !data.ok && data.error_code === 429 && data.parameters?.retry_after) {
    return { status: "retry", delaySeconds: data.parameters.retry_after, errorCode: 429 };
  }
  if (!data.ok && response.status >= 400 && response.status < 500 && response.status !== 429) {
    return { status: "failed", errorCode: data.error_code ?? response.status };
  }
  return { status: "uncertain", errorCode: data.error_code ?? response.status };
}

export function telegramChannelConfig(): ChannelConfig | null {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = process.env.TELEGRAM_CHANNEL_ID?.trim();
  if (!token && !chatId) return null;
  if (!token || !chatId) {
    console.error("Telegram disabled: both TELEGRAM_BOT_TOKEN and TELEGRAM_CHANNEL_ID are required");
    return null;
  }
  return { token, chatId };
}

export async function telegramPublishingEnabled() {
  const settings = await prisma.telegramPublishingSettings.findUniqueOrThrow({
    where: { id: 1 },
    select: { enabled: true },
  });
  return settings.enabled;
}

export async function processTelegramListings(config: ChannelConfig) {
  if (!(await telegramPublishingEnabled())) return;

  const missing = await prisma.listing.findMany({
    where: { status: "approved", isPaused: false, telegramPost: null },
    select: { id: true },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    take: 100,
  });
  if (missing.length) {
    await prisma.telegramListingPost.createMany({
      data: missing.map(({ id }) => ({ listingId: id })),
      skipDuplicates: true,
    });
  }

  const pending = await prisma.telegramListingPost.findFirst({
    where: {
      status: "pending",
      nextAttemptAt: { lte: new Date() },
      listing: { status: "approved", isPaused: false },
    },
    orderBy: [{ nextAttemptAt: "asc" }, { listingId: "asc" }],
    select: { listingId: true },
  });
  if (!pending) return;
  const claimed = await prisma.telegramListingPost.updateMany({
    where: { listingId: pending.listingId, status: "pending", nextAttemptAt: { lte: new Date() } },
    data: { status: "sending", errorCode: null },
  });
  if (!claimed.count) return;

  const listing = await prisma.listing.findFirst({
    where: { id: pending.listingId, status: "approved", isPaused: false },
    select: {
      id: true,
      type: true,
      title: true,
      locations: true,
      category: { select: { name: true } },
    },
  });
  if (!listing || !(await telegramPublishingEnabled())) {
    await prisma.telegramListingPost.updateMany({
      where: { listingId: pending.listingId, status: "sending" },
      data: { status: "pending" },
    });
    return;
  }
  const result = await sendTelegramListing(config, telegramListingText(listing));
  if (result.status === "sent") {
    await prisma.telegramListingPost.updateMany({
      where: { listingId: listing.id, status: "sending" },
      data: { status: "sent", messageId: result.messageId, errorCode: null },
    });
  } else if (result.status === "retry") {
    await prisma.telegramListingPost.updateMany({
      where: { listingId: listing.id, status: "sending" },
      data: {
        status: "pending",
        nextAttemptAt: new Date(Date.now() + result.delaySeconds * 1000),
        errorCode: result.errorCode,
      },
    });
    console.error(`Telegram rate limit for listing ${listing.id}; retry in ${result.delaySeconds}s`);
  } else {
    await prisma.telegramListingPost.updateMany({
      where: { listingId: listing.id, status: "sending" },
      data: { status: result.status, errorCode: result.errorCode },
    });
    console.error(`Telegram delivery ${result.status} for listing ${listing.id}; code ${result.errorCode ?? "unknown"}`);
  }
}

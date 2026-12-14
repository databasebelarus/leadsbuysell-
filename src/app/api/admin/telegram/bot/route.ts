import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { getTelegramBotIdentity, TelegramBotLookupError } from "@/lib/telegram-listings";

export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;

  const headers = { "Cache-Control": "private, no-store" };
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) return NextResponse.json({ bot: null }, { headers });

  try {
    const bot = await getTelegramBotIdentity(token);
    return NextResponse.json({ bot }, { headers });
  } catch (error) {
    if (!(error instanceof TelegramBotLookupError)) throw error;
    console.error("Telegram bot identity lookup failed");
    return NextResponse.json({ error: "Не удалось определить бота Telegram" }, { status: 502, headers });
  }
}

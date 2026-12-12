import { NextResponse } from "next/server";
import { badRequest, requireAdmin } from "@/lib/auth";
import {
  formatServicePrice,
  parseServicePrice,
} from "@/lib/paid-service-pricing";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;

  const [settings, orders, topups] = await Promise.all([
    prisma.paidServiceSettings.findUnique({ where: { id: 1 } }),
    prisma.paidServiceOrder.findMany({
      where: {
        OR: [
          { status: { in: ["creating", "pending", "review"] } },
          { status: "paid", fulfilledAt: null },
        ],
      },
      select: {
        id: true, userId: true, listingId: true, service: true, status: true,
        amountMinor: true, currency: true, createdAt: true,
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    prisma.walletTopup.findMany({
      where: { status: { in: ["creating", "pending", "review"] } },
      select: { id: true, userId: true, status: true, amountMinor: true, createdAt: true },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
  ]);
  return NextResponse.json({
    currency: settings?.currency ?? "USD",
    placementPrice: settings?.placementPriceMinor == null ? "" : formatServicePrice(settings.placementPriceMinor),
    bumpPrice: settings?.bumpPriceMinor == null ? "" : formatServicePrice(settings.bumpPriceMinor),
    orders,
    topups,
  }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function PUT(request: Request) {
  const { error } = await requireAdmin();
  if (error) return error;

  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || !("currency" in body) ||
      !("placementPrice" in body) || !("bumpPrice" in body) ||
      body.currency !== "USD") {
    return badRequest("Пока поддерживаются только цены в USD");
  }
  const placementPriceMinor = parseServicePrice(body.placementPrice);
  const bumpPriceMinor = parseServicePrice(body.bumpPrice);
  if (placementPriceMinor === undefined || bumpPriceMinor === undefined) {
    return badRequest("Введите положительную цену с точностью до двух знаков или оставьте поле пустым");
  }
  await prisma.paidServiceSettings.upsert({
    where: { id: 1 },
    create: { id: 1, currency: body.currency, placementPriceMinor, bumpPriceMinor },
    update: { currency: body.currency, placementPriceMinor, bumpPriceMinor },
  });
  return NextResponse.json({ ok: true });
}

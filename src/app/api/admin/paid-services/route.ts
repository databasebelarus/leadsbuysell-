import { NextResponse } from "next/server";
import { badRequest, requireAdmin } from "@/lib/auth";
import {
  formatServicePrice,
  parseServicePrice,
} from "@/lib/paid-service-pricing";
import { prisma } from "@/lib/prisma";
import { countActivePlacements } from "@/lib/paid-placement-slots";
import { DEFAULT_PLACEMENT_DURATION_DAYS, parsePlacementDuration } from "@/lib/paid-placement";
import { parseListingsPerCategoryLimit } from "@/lib/listing-limits";
import { DEFAULT_LISTING_LIFETIME_DAYS, parseListingLifetimeDays } from "@/lib/listing-lifetime";

const MAX_PLACEMENT_SLOTS = 100;

/** Пустая строка — лимит не задан; иначе целое число от 1 до 100. */
function parsePlacementSlots(value: unknown): number | null | undefined {
  if (value === "") return null;
  if (typeof value !== "string" || !/^[1-9]\d{0,2}$/.test(value)) return undefined;
  const slots = Number(value);
  return slots <= MAX_PLACEMENT_SLOTS ? slots : undefined;
}

export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;

  const [settings, orders, topups, usedSlots] = await Promise.all([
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
    countActivePlacements(new Date()),
  ]);

  // Имена пользователей для карточек заказов и пополнений.
  const userIds = [...new Set([...orders, ...topups].map((item) => item.userId))];
  const users = userIds.length
    ? await prisma.user.findMany({
        where: { id: { in: userIds } },
        select: { id: true, name: true },
      })
    : [];
  const userNames = new Map(users.map((user) => [user.id, user.name]));

  return NextResponse.json({
    currency: settings?.currency ?? "USD",
    placementPrice: settings?.placementPriceMinor == null ? "" : formatServicePrice(settings.placementPriceMinor),
    bumpPrice: settings?.bumpPriceMinor == null ? "" : formatServicePrice(settings.bumpPriceMinor),
    placementSlots: settings?.placementSlots == null ? "" : String(settings.placementSlots),
    listingsPerCategoryLimit:
      settings?.listingsPerCategoryLimit == null
        ? ""
        : String(settings.listingsPerCategoryLimit),
    placementDurationDays: String(settings?.placementDurationDays ?? DEFAULT_PLACEMENT_DURATION_DAYS),
    listingLifetimeDays: String(settings?.listingLifetimeDays ?? DEFAULT_LISTING_LIFETIME_DAYS),
    walletTopupsEnabled: settings?.walletTopupsEnabled ?? true,
    usedSlots,
    orders: orders.map((order) => ({ ...order, userName: userNames.get(order.userId) ?? null })),
    topups: topups.map((topup) => ({ ...topup, userName: userNames.get(topup.userId) ?? null })),
  }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function PUT(request: Request) {
  const { error } = await requireAdmin();
  if (error) return error;

  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || !("currency" in body) ||
      !("placementPrice" in body) || !("bumpPrice" in body) ||
      !("placementSlots" in body) || !("placementDurationDays" in body) || !("walletTopupsEnabled" in body) ||
      !("listingsPerCategoryLimit" in body) || !("listingLifetimeDays" in body) ||
      body.currency !== "USD" || typeof body.walletTopupsEnabled !== "boolean") {
    return badRequest("Пока поддерживаются только цены в USD");
  }
  const placementPriceMinor = parseServicePrice(body.placementPrice);
  const bumpPriceMinor = parseServicePrice(body.bumpPrice);
  if (placementPriceMinor === undefined || bumpPriceMinor === undefined) {
    return badRequest("Введите положительную цену с точностью до двух знаков или оставьте поле пустым");
  }
  const placementSlots = parsePlacementSlots(body.placementSlots);
  if (placementSlots === undefined) {
    return badRequest("Количество мест — целое число от 1 до 100 или пустое поле");
  }
  const placementDurationDays = parsePlacementDuration(body.placementDurationDays);
  if (placementDurationDays === undefined) {
    return badRequest("Срок размещения — целое число от 1 до 365 дней");
  }
  const listingsPerCategoryLimit = parseListingsPerCategoryLimit(
    body.listingsPerCategoryLimit,
  );
  if (listingsPerCategoryLimit === undefined) {
    return badRequest("Лимит объявлений в категории — целое число от 1 до 100 или пустое поле");
  }
  const listingLifetimeDays = parseListingLifetimeDays(body.listingLifetimeDays);
  if (listingLifetimeDays === undefined) {
    return badRequest("Срок жизни объявления — целое число от 1 до 365 дней");
  }
  await prisma.paidServiceSettings.upsert({
    where: { id: 1 },
    create: {
      id: 1,
      currency: body.currency,
      placementPriceMinor,
      bumpPriceMinor,
      placementSlots,
      placementDurationDays,
      walletTopupsEnabled: body.walletTopupsEnabled,
      listingsPerCategoryLimit,
      listingLifetimeDays,
    },
    update: {
      currency: body.currency,
      placementPriceMinor,
      bumpPriceMinor,
      placementSlots,
      placementDurationDays,
      walletTopupsEnabled: body.walletTopupsEnabled,
      listingsPerCategoryLimit,
      listingLifetimeDays,
    },
  });
  return NextResponse.json({ ok: true });
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, requireUser } from "@/lib/auth";
import { gmpayTestConfig } from "@/lib/gmpay-test-gateway";
import { PaidServiceError } from "@/lib/paid-service-orders";
import { placementSlotsLeft } from "@/lib/paid-placement-slots";
import { prisma } from "@/lib/prisma";
import { purchaseWithWallet } from "@/lib/test-wallet";
import { DEFAULT_PLACEMENT_DURATION_DAYS, MAX_PLACEMENT_DURATION_DAYS } from "@/lib/paid-placement";

const requestSchema = z.object({
  listingId: z.number().int().positive(),
  id: z.string().uuid(),
  service: z.enum(["placement", "bump"]),
  currency: z.literal("USD"),
  amountMinor: z.number().int().positive().max(100_000_000),
  placementDurationDays: z.number().int().min(1).max(MAX_PLACEMENT_DURATION_DAYS).optional(),
}).refine((value) => value.service !== "placement" || value.placementDurationDays !== undefined, {
  message: "Обновите страницу и проверьте срок размещения",
});

export async function GET() {
  const { user, error } = await requireUser();
  if (error) return error;
  const [settings, orders, slotsLeft] = await Promise.all([
    prisma.paidServiceSettings.findUnique({ where: { id: 1 } }),
    prisma.paidServiceOrder.findMany({
      where: {
        userId: user!.id,
        OR: [
          { status: { in: ["creating", "pending", "review"] } },
          { status: "paid", fulfilledAt: null },
        ],
      },
      select: { id: true, listingId: true, service: true, status: true, paymentUrl: true, currency: true, amountMinor: true },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    placementSlotsLeft(new Date()),
  ]);
  return NextResponse.json({
    enabled: Boolean(gmpayTestConfig()),
    currency: settings?.currency ?? "USD",
    placementPriceMinor: settings?.placementPriceMinor ?? null,
    bumpPriceMinor: settings?.bumpPriceMinor ?? null,
    placementSlotsLeft: slotsLeft,
    placementDurationDays: settings?.placementDurationDays ?? DEFAULT_PLACEMENT_DURATION_DAYS,
    orders,
  }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const { user, error } = await requireUser();
  if (error) return error;
  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("Проверьте данные заказа");
  try {
    const { id, listingId, service, amountMinor, placementDurationDays } = parsed.data;
    const transaction = await purchaseWithWallet(user!.id, id, listingId, service, amountMinor, placementDurationDays);
    return NextResponse.json({ id: transaction.id, balanceMinor: transaction.balanceAfterMinor });
  } catch (err) {
    if (err instanceof PaidServiceError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("Wallet service purchase failed", err);
    return NextResponse.json({
      error: "Не удалось подтвердить покупку. Повторите запрос этой же услуги.",
    }, { status: 503 });
  }
}

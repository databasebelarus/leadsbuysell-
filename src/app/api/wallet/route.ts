import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, requireUser, unauthorized } from "@/lib/auth";
import { GmpayGatewayError, gmpayTestConfig } from "@/lib/gmpay-test-gateway";
import { PaidServiceError } from "@/lib/paid-service-orders";
import { prisma } from "@/lib/prisma";
import { createWalletTopup, reconcileWalletTopup } from "@/lib/test-wallet";

const topupSchema = z.object({
  id: z.string().uuid(),
  amountMinor: z.number().int().positive().max(100_000_000),
});

export async function GET() {
  const { user, error } = await requireUser();
  if (error) return error;
  if (!user) return unauthorized();
  const [wallet, settings, topups, transactions] = await Promise.all([
    prisma.wallet.findUnique({ where: { userId: user.id }, select: { balanceMinor: true } }),
    prisma.paidServiceSettings.findUnique({
      where: { id: 1 },
      select: { walletTopupsEnabled: true },
    }),
    prisma.walletTopup.findMany({
      where: {
        userId: user.id,
        OR: [
          { status: { in: ["creating", "pending"] }, isHidden: false },
          { status: "review" },
        ],
      },
      select: { id: true, amountMinor: true, status: true, paymentUrl: true, createdAt: true, expiresAt: true },
      orderBy: { createdAt: "desc" }, take: 100,
    }),
    prisma.walletTransaction.findMany({
      where: { userId: user.id },
      select: { id: true, kind: true, amountMinor: true, balanceAfterMinor: true, listingId: true, createdAt: true },
      orderBy: { createdAt: "desc" }, take: 100,
    }),
  ]);
  return NextResponse.json({
    enabled: Boolean(gmpayTestConfig()) && (settings?.walletTopupsEnabled ?? true),
    balanceMinor: wallet?.balanceMinor ?? 0,
    topups,
    transactions,
  },
    { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const { user, error } = await requireUser();
  if (error) return error;
  if (!user) return unauthorized();
  const parsed = topupSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("Укажите сумму пополнения в USD с точностью до цента");
  try {
    const order = await createWalletTopup(user.id, parsed.data.id, parsed.data.amountMinor);
    const result = await reconcileWalletTopup(order.id);
    return NextResponse.json({ id: result.id, status: result.status, paymentUrl: result.paymentUrl });
  } catch (error) {
    if (error instanceof PaidServiceError) return NextResponse.json({ error: error.message }, { status: error.status });
    if (error instanceof GmpayGatewayError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    console.error("Wallet top-up failed", error);
    const detail = error instanceof Error && error.message
      ? error.message
      : "Не удалось получить счёт";
    return NextResponse.json({ error: detail }, { status: 503 });
  }
}

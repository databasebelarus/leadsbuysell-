import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, requireAdmin, unauthorized } from "@/lib/auth";
import { GmpayGatewayError } from "@/lib/gmpay-test-gateway";
import { PaidServiceError } from "@/lib/paid-service-orders";
import { closeReviewedWalletTopup } from "@/lib/test-wallet";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireAdmin();
  if (error) return error;
  if (!user) return unauthorized();
  const { id } = await params;
  const body: unknown = await request.json().catch(() => null);
  if (!z.string().uuid().safeParse(id).success ||
      !z.object({ confirmed: z.literal(true) }).safeParse(body).success) {
    return badRequest("Подтвердите проверку счёта в GMPay");
  }
  try {
    await closeReviewedWalletTopup(id, user.id);
    return NextResponse.json({ ok: true });
  } catch (closeError) {
    if (closeError instanceof PaidServiceError) {
      return NextResponse.json({ error: closeError.message }, { status: closeError.status });
    }
    if (closeError instanceof GmpayGatewayError) {
      return NextResponse.json({ error: closeError.message }, { status: 503 });
    }
    console.error("Wallet top-up review closure failed", closeError);
    return NextResponse.json({ error: "Не удалось закрыть счёт. Повторите проверку." }, { status: 503 });
  }
}

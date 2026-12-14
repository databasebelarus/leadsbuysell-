import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, requireAdmin, unauthorized } from "@/lib/auth";
import { GmpayGatewayError } from "@/lib/gmpay-test-gateway";
import { PaidServiceError } from "@/lib/paid-service-orders";
import { creditReviewedWalletTopup } from "@/lib/test-wallet";

const creditSchema = z.object({
  network: z.enum(["tron", "bsc", "polygon", "ethereum", "solana"]),
  transactionHash: z.string().trim().min(1).max(128),
  confirmedFullPayment: z.literal(true),
  confirmedHistoryChecked: z.literal(true),
});

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { user, error } = await requireAdmin();
  if (error) return error;
  if (!user) return unauthorized();
  const { id } = await params;
  const body: unknown = await request.json().catch(() => null);
  const parsed = creditSchema.safeParse(body);
  if (!z.string().uuid().safeParse(id).success || !parsed.success) {
    return badRequest("Укажите сеть, хеш и подтвердите обе проверки платежа");
  }
  try {
    await creditReviewedWalletTopup(id, user.id, parsed.data.network, parsed.data.transactionHash);
    return NextResponse.json({ ok: true });
  } catch (creditError) {
    if (creditError instanceof PaidServiceError) {
      return NextResponse.json({ error: creditError.message }, { status: creditError.status });
    }
    if (creditError instanceof GmpayGatewayError) {
      return NextResponse.json({ error: creditError.message }, { status: 503 });
    }
    console.error("Wallet top-up manual credit failed", creditError);
    return NextResponse.json({ error: "Не удалось зачислить платёж. Повторите проверку." }, { status: 503 });
  }
}

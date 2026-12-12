import { NextResponse } from "next/server";
import { requireUser, unauthorized } from "@/lib/auth";
import { GmpayGatewayError } from "@/lib/gmpay-test-gateway";
import { PaidServiceError } from "@/lib/paid-service-orders";
import { cancelWalletTopup } from "@/lib/test-wallet";

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { user, error } = await requireUser();
  if (error) return error;
  if (!user) return unauthorized();

  const { id } = await params;
  try {
    const topup = await cancelWalletTopup(user.id, id);
    return NextResponse.json({ id: topup.id, status: topup.status });
  } catch (cancelError) {
    if (cancelError instanceof PaidServiceError) {
      return NextResponse.json(
        { error: cancelError.message },
        { status: cancelError.status },
      );
    }
    if (cancelError instanceof GmpayGatewayError) {
      return NextResponse.json({ error: cancelError.message }, { status: 503 });
    }
    console.error("Wallet top-up cancellation failed", cancelError);
    return NextResponse.json(
      { error: "Не удалось отменить пополнение. Повторите попытку." },
      { status: 503 },
    );
  }
}

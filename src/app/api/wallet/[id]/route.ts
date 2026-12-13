import { NextResponse } from "next/server";
import { requireUser, unauthorized } from "@/lib/auth";
import { PaidServiceError } from "@/lib/paid-service-orders";
import { hideWalletTopup } from "@/lib/test-wallet";

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { user, error } = await requireUser();
  if (error) return error;
  if (!user) return unauthorized();

  const { id } = await params;
  try {
    const topup = await hideWalletTopup(user.id, id);
    return NextResponse.json({ id: topup.id, status: topup.status });
  } catch (hideError) {
    if (hideError instanceof PaidServiceError) {
      return NextResponse.json(
        { error: hideError.message },
        { status: hideError.status },
      );
    }
    console.error("Wallet top-up hiding failed", hideError);
    return NextResponse.json(
      { error: "Не удалось скрыть счёт. Повторите попытку." },
      { status: 503 },
    );
  }
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, requireUser, unauthorized } from "@/lib/auth";
import { PaidServiceError, reconcilePaidServiceOrder } from "@/lib/paid-service-orders";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  const { user, error } = await requireUser();
  if (error) return error;
  if (!user) return unauthorized();
  const parsed = z.object({ id: z.string().uuid() }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("Некорректный счёт");
  const order = await prisma.paidServiceOrder.findFirst({ where: { id: parsed.data.id, userId: user.id } });
  if (!order) return NextResponse.json({ error: "Счёт не найден" }, { status: 404 });
  try {
    const result = await reconcilePaidServiceOrder(order.id);
    return NextResponse.json({ id: result.id, status: result.status, paymentUrl: result.paymentUrl });
  } catch (error) {
    if (error instanceof PaidServiceError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error("Legacy test invoice retry failed", error);
    return NextResponse.json({ error: "Не удалось проверить счёт. Повторите позже." }, { status: 503 });
  }
}

import { NextResponse } from "next/server";
import { badRequest, forbidden, requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { user: admin, error } = await requireAdmin();
  if (error) return error;
  if (!admin) return forbidden();

  const { id } = await params;
  const userId = Number(id);
  if (!Number.isSafeInteger(userId) || userId < 1) {
    return badRequest("Некорректный ID пользователя");
  }
  if (userId === admin.id) {
    return badRequest("Нельзя заблокировать или разблокировать свой аккаунт");
  }

  const body: unknown = await request.json().catch(() => null);
  if (
    !body ||
    typeof body !== "object" ||
    !("isBlocked" in body) ||
    typeof body.isBlocked !== "boolean"
  ) {
    return badRequest("Укажите статус блокировки");
  }

  const result = await prisma.user.updateMany({
    where: { id: userId, role: "user" },
    data: { isBlocked: body.isBlocked },
  });
  if (result.count !== 1) {
    return NextResponse.json({ error: "Пользователь не найден" }, { status: 404 });
  }

  return NextResponse.json({ ok: true, isBlocked: body.isBlocked });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { user: admin, error } = await requireAdmin();
  if (error) return error;
  if (!admin) return forbidden();

  const { id } = await params;
  const userId = Number(id);
  if (!Number.isSafeInteger(userId) || userId < 1) {
    return badRequest("Некорректный ID пользователя");
  }
  if (userId === admin.id) {
    return badRequest("Нельзя удалить свой аккаунт");
  }

  const result = await prisma.user.deleteMany({
    where: {
      id: userId,
      role: "user",
      listings: { none: { paidServiceReservations: { some: {} } } },
      wallet: { is: null },
      reportsFiled: { none: {} },
      reportsReceived: { none: {} },
    },
  });
  if (result.count !== 1) {
    const user = await prisma.user.findFirst({ where: { id: userId, role: "user" }, select: { id: true } });
    if (user) {
      return NextResponse.json({ error: "Нельзя удалить аккаунт с кошельком, жалобами или незавершёнными платежами" }, { status: 409 });
    }
    return NextResponse.json({ error: "Пользователь не найден" }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}

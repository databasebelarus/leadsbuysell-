import { NextResponse } from "next/server";
import {
  badRequest,
  hashPassword,
  requireUser,
  verifyPassword,
} from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { changePasswordSchema } from "@/lib/validations";

export async function PATCH(request: Request) {
  const { user, error } = await requireUser();
  if (error) return error;

  const body = await request.json().catch(() => null);
  const parsed = changePasswordSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest("Ошибка валидации", parsed.error.flatten());
  }

  const account = await prisma.user.findUnique({
    where: { id: user!.id },
    select: { passwordHash: true },
  });
  if (!account) {
    return NextResponse.json({ error: "Пользователь не найден" }, { status: 404 });
  }

  if (!(await verifyPassword(parsed.data.currentPassword, account.passwordHash))) {
    return badRequest("Текущий пароль указан неверно");
  }

  await prisma.user.update({
    where: { id: user!.id },
    data: { passwordHash: await hashPassword(parsed.data.newPassword) },
  });

  return NextResponse.json({ ok: true });
}

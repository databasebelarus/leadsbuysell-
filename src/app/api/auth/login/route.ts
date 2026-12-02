import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  createToken,
  setAuthCookie,
  verifyPassword,
  badRequest,
  unauthorized,
} from "@/lib/auth";
import { loginSchema } from "@/lib/validations";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest("Ошибка валидации", parsed.error.flatten());
  }

  const user = await prisma.user.findUnique({
    where: { email: parsed.data.email },
  });
  if (!user || !(await verifyPassword(parsed.data.password, user.passwordHash))) {
    return unauthorized("Неверный email или пароль");
  }

  const session = {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
  };
  const token = await createToken(session);
  const response = NextResponse.json({ user: session });
  setAuthCookie(response, token);
  return response;
}

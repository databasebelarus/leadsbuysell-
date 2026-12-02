import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  createToken,
  hashPassword,
  setAuthCookie,
  badRequest,
} from "@/lib/auth";
import { registerSchema } from "@/lib/validations";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest("Ошибка валидации", parsed.error.flatten());
  }

  const { name, email, password } = parsed.data;
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return badRequest("Email уже зарегистрирован");
  }

  const user = await prisma.user.create({
    data: {
      name,
      email,
      passwordHash: await hashPassword(password),
    },
  });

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

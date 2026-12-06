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
import { cleanupExpiredUnverifiedAccounts } from "@/lib/unverified-account-cleanup";
import { isIP } from "node:net";
import { getCountryCode } from "@/lib/ip-country";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest("Ошибка валидации", parsed.error.flatten());
  }

  const email = parsed.data.email.toLowerCase();
  await cleanupExpiredUnverifiedAccounts(email);
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !(await verifyPassword(parsed.data.password, user.passwordHash))) {
    return unauthorized("Неверный email или пароль");
  }
  if (user.isBlocked) {
    return NextResponse.json(
      {
        error: "Аккаунт заблокирован. Обратитесь в службу поддержки.",
        code: "ACCOUNT_BLOCKED",
      },
      { status: 403 },
    );
  }
  if (!user.emailVerifiedAt) {
    return NextResponse.json(
      {
        error: "Подтвердите email по ссылке из письма.",
        code: "EMAIL_NOT_VERIFIED",
      },
      { status: 403 },
    );
  }

  const requestedIp = request.headers.get("x-real-ip")?.trim() ?? null;
  const lastLoginIp = requestedIp && isIP(requestedIp) ? requestedIp : null;
  let lastLoginCountry: string | null = null;
  if (lastLoginIp) {
    try {
      lastLoginCountry = await getCountryCode(lastLoginIp);
    } catch (error) {
      console.error("Не удалось определить страну пользователя при входе", error);
    }
  }
  const loggedInAt = new Date();
  await prisma.user.update({
    where: { id: user.id },
    data: {
      lastLoginAt: loggedInAt,
      lastLoginIp,
      lastLoginCountry,
      lastActiveAt: loggedInAt,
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

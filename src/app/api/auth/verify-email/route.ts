import { NextResponse } from "next/server";
import { createToken, badRequest, setAuthCookie } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { verifyEmailSchema } from "@/lib/validations";
import { hashEmailVerificationToken } from "@/lib/email-verification";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = verifyEmailSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest("Некорректная ссылка подтверждения");
  }

  const now = new Date();
  const tokenHash = hashEmailVerificationToken(parsed.data.token);
  const user = await prisma.$transaction(async (transaction) => {
    const verificationToken =
      await transaction.emailVerificationToken.findUnique({
        where: { tokenHash },
      });

    if (!verificationToken || verificationToken.expiresAt <= now) return null;

    const account = await transaction.user.findUnique({
      where: { id: verificationToken.userId },
      select: { isBlocked: true },
    });
    if (!account || account.isBlocked) return null;

    const deleted = await transaction.emailVerificationToken.deleteMany({
      where: {
        id: verificationToken.id,
        expiresAt: { gt: now },
      },
    });
    if (deleted.count !== 1) return null;

    const verifiedUser = await transaction.user.update({
      where: { id: verificationToken.userId },
      data: { emailVerifiedAt: now },
      select: { id: true, email: true, name: true, role: true },
    });
    await transaction.emailVerificationToken.deleteMany({
      where: { userId: verificationToken.userId },
    });

    return verifiedUser;
  });

  if (!user) {
    return NextResponse.json(
      {
        error: "Ссылка недействительна или устарела. Запросите новое письмо.",
      },
      { status: 400 },
    );
  }

  const session = {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
  };
  const response = NextResponse.json({ user: session });
  setAuthCookie(response, await createToken(session));
  return response;
}

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { badRequest, hashPassword } from "@/lib/auth";
import { registerSchema } from "@/lib/validations";
import {
  createEmailVerificationToken,
  EMAIL_VERIFICATION_TOKEN_TTL_MS,
  EmailConfigurationError,
  type EmailConfiguration,
  getEmailConfiguration,
  hashEmailVerificationToken,
  sendEmailVerification,
} from "@/lib/email-verification";
import { cleanupExpiredUnverifiedAccounts } from "@/lib/unverified-account-cleanup";
import { LEGAL_DOCUMENTS_VERSION } from "@/lib/legal";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest("Ошибка валидации", parsed.error.flatten());
  }

  const { name, password } = parsed.data;
  const email = parsed.data.email.toLowerCase();
  await cleanupExpiredUnverifiedAccounts(email);
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return badRequest("Email уже зарегистрирован");
  }

  let emailConfiguration: EmailConfiguration;
  try {
    emailConfiguration = getEmailConfiguration();
  } catch (error) {
    if (error instanceof EmailConfigurationError) {
      return NextResponse.json(
        { error: "Отправка писем пока не настроена." },
        { status: 503 },
      );
    }
    throw error;
  }

  const token = createEmailVerificationToken();
  const now = new Date();
  const user = await prisma.$transaction(async (transaction) => {
    const createdUser = await transaction.user.create({
      data: {
        name,
        email,
        passwordHash: await hashPassword(password),
        verificationEmailSentAt: now,
        legalAcceptedAt: now,
        legalDocumentsVersion: LEGAL_DOCUMENTS_VERSION,
      },
      select: { id: true },
    });

    await transaction.emailVerificationToken.create({
      data: {
        userId: createdUser.id,
        tokenHash: hashEmailVerificationToken(token),
        expiresAt: new Date(now.getTime() + EMAIL_VERIFICATION_TOKEN_TTL_MS),
      },
    });

    return createdUser;
  });

  try {
    await sendEmailVerification(emailConfiguration, email, token);
  } catch (error) {
    console.error("Failed to send registration verification email", error);
    await prisma.user.updateMany({
      where: { id: user.id, emailVerifiedAt: null },
      data: { verificationEmailSentAt: null },
    });
    return NextResponse.json(
      {
        error: "Аккаунт создан, но письмо не отправилось. Запросите его повторно.",
        emailPending: true,
      },
      { status: 502 },
    );
  }

  return NextResponse.json({
    message: "Письмо отправлено. Подтвердите email, чтобы войти.",
  });
}

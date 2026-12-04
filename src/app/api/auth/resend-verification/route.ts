import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { badRequest } from "@/lib/auth";
import { resendVerificationSchema } from "@/lib/validations";
import {
  createEmailVerificationToken,
  EMAIL_VERIFICATION_RESEND_COOLDOWN_MS,
  EMAIL_VERIFICATION_TOKEN_TTL_MS,
  EmailConfigurationError,
  type EmailConfiguration,
  getEmailConfiguration,
  hashEmailVerificationToken,
  sendEmailVerification,
} from "@/lib/email-verification";
import {
  cleanupExpiredUnverifiedAccounts,
  UNVERIFIED_ACCOUNT_RETENTION_MS,
} from "@/lib/unverified-account-cleanup";

const GENERIC_RESPONSE = {
  message:
    "Запрос обработан. Если для этого адреса есть неподтверждённый аккаунт, мы отправим письмо. Если письма нет, проверьте папку «Спам» или попробуйте снова через минуту.",
};

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = resendVerificationSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest("Некорректный email", parsed.error.flatten());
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

  const email = parsed.data.email.toLowerCase();
  const now = new Date();
  await cleanupExpiredUnverifiedAccounts(email, now);
  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      email: true,
      emailVerifiedAt: true,
      createdAt: true,
      isBlocked: true,
    },
  });

  if (!user || user.emailVerifiedAt || user.isBlocked) {
    return NextResponse.json(GENERIC_RESPONSE);
  }

  if (
    user.createdAt <= new Date(now.getTime() - UNVERIFIED_ACCOUNT_RETENTION_MS)
  ) {
    return NextResponse.json(GENERIC_RESPONSE);
  }

  const cutoff = new Date(now.getTime() - EMAIL_VERIFICATION_RESEND_COOLDOWN_MS);
  const token = createEmailVerificationToken();
  const tokenHash = hashEmailVerificationToken(token);
  const maySend = await prisma.$transaction(async (transaction) => {
    const claimed = await transaction.user.updateMany({
      where: {
        id: user.id,
        emailVerifiedAt: null,
        isBlocked: false,
        OR: [
          { verificationEmailSentAt: null },
          { verificationEmailSentAt: { lt: cutoff } },
        ],
      },
      data: { verificationEmailSentAt: now },
    });

    if (claimed.count !== 1) return false;

    await transaction.emailVerificationToken.deleteMany({
      where: { userId: user.id },
    });
    await transaction.emailVerificationToken.deleteMany({
      where: { expiresAt: { lte: now } },
    });
    await transaction.emailVerificationToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt: new Date(now.getTime() + EMAIL_VERIFICATION_TOKEN_TTL_MS),
      },
    });

    return true;
  });

  if (!maySend) return NextResponse.json(GENERIC_RESPONSE);

  try {
    await sendEmailVerification(emailConfiguration, user.email, token);
  } catch (error) {
    console.error("Failed to resend verification email", error);
    return NextResponse.json(
      { error: "Не удалось отправить письмо. Попробуйте позже." },
      { status: 502 },
    );
  }

  return NextResponse.json(GENERIC_RESPONSE);
}

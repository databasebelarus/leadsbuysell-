import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { badRequest } from "@/lib/auth";
import { resendVerificationSchema } from "@/lib/validations";
import {
  EmailConfigurationError,
  type EmailConfiguration,
  getEmailConfiguration,
} from "@/lib/email-verification";
import { issueVerificationEmail } from "@/lib/verification-email";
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

  try {
    await issueVerificationEmail(emailConfiguration, user.id, user.email, now);
  } catch (error) {
    console.error("Failed to resend verification email", error);
    return NextResponse.json(
      { error: "Не удалось отправить письмо. Попробуйте позже." },
      { status: 502 },
    );
  }

  return NextResponse.json(GENERIC_RESPONSE);
}

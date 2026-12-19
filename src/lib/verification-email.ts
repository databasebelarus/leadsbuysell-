import { prisma } from "@/lib/prisma";
import {
  createEmailVerificationToken,
  EMAIL_VERIFICATION_RESEND_COOLDOWN_MS,
  EMAIL_VERIFICATION_TOKEN_TTL_MS,
  hashEmailVerificationToken,
  sendEmailVerification,
  type EmailConfiguration,
} from "@/lib/email-verification";

/**
 * Issues a fresh verification token for an unverified account and sends the letter.
 * Returns "cooldown" when a letter was already sent within the resend window.
 */
export async function issueVerificationEmail(
  config: EmailConfiguration,
  userId: number,
  email: string,
  now = new Date(),
): Promise<"sent" | "cooldown"> {
  const cutoff = new Date(now.getTime() - EMAIL_VERIFICATION_RESEND_COOLDOWN_MS);
  const token = createEmailVerificationToken();
  const tokenHash = hashEmailVerificationToken(token);

  const claimed = await prisma.$transaction(async (transaction) => {
    const updated = await transaction.user.updateMany({
      where: {
        id: userId,
        emailVerifiedAt: null,
        isBlocked: false,
        OR: [
          { verificationEmailSentAt: null },
          { verificationEmailSentAt: { lt: cutoff } },
        ],
      },
      data: { verificationEmailSentAt: now },
    });

    if (updated.count !== 1) return false;

    await transaction.emailVerificationToken.deleteMany({
      where: { userId },
    });
    await transaction.emailVerificationToken.deleteMany({
      where: { expiresAt: { lte: now } },
    });
    await transaction.emailVerificationToken.create({
      data: {
        userId,
        tokenHash,
        expiresAt: new Date(now.getTime() + EMAIL_VERIFICATION_TOKEN_TTL_MS),
      },
    });

    return true;
  });

  if (!claimed) return "cooldown";

  await sendEmailVerification(config, email, token);
  return "sent";
}

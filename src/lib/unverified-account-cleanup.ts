import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

export const UNVERIFIED_ACCOUNT_RETENTION_MS = 24 * 60 * 60 * 1000;

export async function cleanupExpiredUnverifiedAccounts(
  email?: string,
  now = new Date(),
) {
  const where: Prisma.UserWhereInput = {
    ...(email ? { email } : {}),
    role: "user",
    isBlocked: false,
    emailVerifiedAt: null,
    createdAt: {
      lt: new Date(now.getTime() - UNVERIFIED_ACCOUNT_RETENTION_MS),
    },
    listings: { none: {} },
    wallet: { is: null },
    emailVerificationTokens: {
      none: { expiresAt: { gt: now } },
    },
  };

  const result = await prisma.user.deleteMany({ where });
  return result.count;
}

export type ExistingAccount = {
  emailVerifiedAt: Date | null;
  isBlocked: boolean;
} | null;

export type RegistrationDecision = "create" | "resend-verification" | "reject";

/**
 * Decides how to handle a registration attempt for an email address.
 * An account that was created but never confirmed must not block the user:
 * registration continues by sending a fresh verification letter.
 */
export function decideRegistration(
  existing: ExistingAccount,
): RegistrationDecision {
  if (!existing) return "create";
  if (existing.emailVerifiedAt || existing.isBlocked) return "reject";
  return "resend-verification";
}

import { createHash, randomBytes } from "node:crypto";

const RESEND_API_URL = "https://api.resend.com/emails";

export const EMAIL_VERIFICATION_TOKEN_TTL_MS = 30 * 60 * 1000;
export const EMAIL_VERIFICATION_RESEND_COOLDOWN_MS = 60 * 1000;

export class EmailConfigurationError extends Error {}

export type EmailConfiguration = {
  apiKey: string;
  from: string;
  appUrl: URL;
};

export function getEmailConfiguration(): EmailConfiguration {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();
  const appUrlValue = process.env.APP_URL?.trim();

  if (!apiKey || !from || !appUrlValue) {
    throw new EmailConfigurationError(
      "RESEND_API_KEY, EMAIL_FROM, and APP_URL must be configured",
    );
  }

  let appUrl: URL;
  try {
    appUrl = new URL(appUrlValue);
  } catch {
    throw new EmailConfigurationError("APP_URL must be a valid URL");
  }

  if (
    (appUrl.protocol !== "http:" && appUrl.protocol !== "https:") ||
    appUrl.username ||
    appUrl.password ||
    (process.env.NODE_ENV === "production" && appUrl.protocol !== "https:")
  ) {
    throw new EmailConfigurationError("APP_URL must use HTTP or HTTPS");
  }

  return { apiKey, from, appUrl };
}

export function createEmailVerificationToken() {
  return randomBytes(32).toString("base64url");
}

export function hashEmailVerificationToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function sendEmailVerification(
  config: EmailConfiguration,
  to: string,
  token: string,
) {
  const verificationUrl = new URL("/verify-email", config.appUrl);
  verificationUrl.searchParams.set("token", token);
  const url = verificationUrl.toString();

  const response = await fetch(RESEND_API_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: config.from,
      to: [to],
      subject: "Подтвердите адрес электронной почты",
      text: `Чтобы подтвердить email, откройте ссылку: ${url}\nСсылка действует 30 минут.`,
      html: `<p>Здравствуйте!</p><p>Чтобы подтвердить адрес электронной почты, нажмите кнопку:</p><p><a href="${url}">Подтвердить email</a></p><p>Ссылка действует 30 минут. Если вы не регистрировались, просто проигнорируйте это письмо.</p>`,
    }),
    signal: AbortSignal.timeout(15_000),
  });

  if (!response.ok) {
    throw new Error(`Resend request failed with status ${response.status}`);
  }
}

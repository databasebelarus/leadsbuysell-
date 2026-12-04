"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

type EmailVerificationFormProps = {
  token: string;
  initialEmail: string;
  sendFailed: boolean;
};

export function EmailVerificationForm({
  token,
  initialEmail,
  sendFailed,
}: EmailVerificationFormProps) {
  const router = useRouter();
  const [email, setEmail] = useState(initialEmail);
  const [message, setMessage] = useState(
    sendFailed
      ? "Аккаунт создан, но письмо не удалось отправить. Запросите его повторно."
      : "",
  );
  const [isError, setIsError] = useState(sendFailed);
  const [loading, setLoading] = useState(false);

  async function verifyEmail() {
    setLoading(true);
    setMessage("");
    setIsError(false);

    try {
      const response = await fetch("/api/auth/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const data = await response.json();

      if (!response.ok) {
        setMessage(data.error || "Не удалось подтвердить email.");
        setIsError(true);
        return;
      }

      router.push(data.user?.role === "admin" ? "/admin" : "/dashboard");
      router.refresh();
    } catch {
      setMessage("Не удалось связаться с сервером. Попробуйте ещё раз.");
      setIsError(true);
    } finally {
      setLoading(false);
    }
  }

  async function resendVerification(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setMessage("");
    setIsError(false);

    try {
      const response = await fetch("/api/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await response.json();

      if (!response.ok) {
        setMessage(data.error || "Не удалось отправить письмо.");
        setIsError(true);
        return;
      }

      setMessage(data.message);
    } catch {
      setMessage("Не удалось связаться с сервером. Попробуйте ещё раз.");
      setIsError(true);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="card-surface rise-in overflow-hidden">
      <div className="h-1 bg-[var(--brand)]" />
      <div className="space-y-6 p-5 sm:p-8">
        <div className="space-y-4">
          <div className="flex size-14 items-center justify-center rounded-2xl bg-[var(--brand-soft)] text-[var(--brand)]">
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              className="size-7"
            >
              <rect x="3" y="5" width="18" height="14" rx="3" />
              <path d="m4 7 8 6 8-6" />
            </svg>
          </div>
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--brand)]">
              {sendFailed ? "Письмо не отправлено" : "Безопасность аккаунта"}
            </p>
            <h1 className="font-[family-name:var(--font-fraunces)] text-3xl leading-tight sm:text-4xl">
              {token
                ? "Подтвердите email"
                : initialEmail && !sendFailed
                  ? "Проверьте почту"
                  : "Подтверждение email"}
            </h1>
            <p className="text-sm leading-relaxed text-[var(--muted)]">
              {sendFailed
                ? "Повторно отправьте письмо с помощью формы ниже."
                : token
                  ? "Нажмите кнопку ниже, чтобы подтвердить адрес электронной почты и войти в аккаунт."
                  : initialEmail
                    ? "Подтвердите email по ссылке из письма. Если письма нет, запросите новую ссылку на этот же адрес ниже."
                    : "Введите адрес электронной почты, указанный при регистрации, чтобы получить ссылку."}
            </p>
            {initialEmail && (
              <p className="break-all rounded-xl bg-[var(--hover-bg)] px-3 py-2 text-sm font-semibold text-[var(--ink)]">
                {initialEmail}
              </p>
            )}
          </div>
        </div>

        {message && (
          <p
            role={isError ? "alert" : "status"}
            aria-live={isError ? "assertive" : "polite"}
            className={`rounded-xl px-3 py-2.5 text-sm ${
              isError
                ? "bg-[var(--danger-soft)] text-[var(--danger)]"
                : "bg-[var(--ok-soft)] text-[var(--ok)]"
            }`}
          >
            {message}
          </p>
        )}

        {token && (
          <button
            type="button"
            className="btn btn-primary w-full"
            onClick={verifyEmail}
            disabled={loading}
          >
            {loading ? "Проверяем…" : "Подтвердить email"}
          </button>
        )}

        <form
          onSubmit={resendVerification}
          className="space-y-4 border-t border-[var(--line)] pt-5"
        >
          <div className="space-y-1">
            <h2 className="font-semibold">Не нашли письмо?</h2>
            <p className="text-sm leading-relaxed text-[var(--muted)]">
              {initialEmail
                ? "Проверьте папку «Спам». Новая ссылка будет отправлена на адрес, указанный выше."
                : "Введите email, который использовали при регистрации. Эта форма не меняет адрес аккаунта."}
            </p>
          </div>
          {!initialEmail && (
            <div className="field">
              <label htmlFor="verification-email">
                Адрес электронной почты аккаунта
              </label>
              <input
                id="verification-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                disabled={loading}
                required
              />
            </div>
          )}
          <button
            type="submit"
            className="btn btn-secondary w-full"
            disabled={loading}
          >
            {loading
              ? "Отправляем…"
              : initialEmail
                ? "Отправить ссылку ещё раз"
                : "Отправить новую ссылку"}
          </button>
        </form>

        <div className="border-t border-[var(--line)] pt-4 text-center text-sm text-[var(--muted)]">
          <Link
            href="/login"
            className="font-semibold text-[var(--brand)] hover:underline"
          >
            Вернуться ко входу
          </Link>
        </div>
      </div>
    </section>
  );
}

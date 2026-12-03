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
      : initialEmail
        ? "Проверьте почту и нажмите на ссылку подтверждения."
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
    <section className="card-surface space-y-4 p-5">
      <h1 className="font-[family-name:var(--font-fraunces)] text-3xl">
        Подтверждение email
      </h1>
      {message && (
        <p
          role="status"
          className={`rounded-xl px-3 py-2 text-sm ${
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
      <form onSubmit={resendVerification} className="space-y-3">
        <p className="text-sm text-[var(--muted)]">
          Не получили письмо или ссылка истекла? Запросите новое.
        </p>
        <div className="field">
          <label htmlFor="verification-email">Email</label>
          <input
            id="verification-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </div>
        <button
          type="submit"
          className="btn btn-secondary w-full"
          disabled={loading}
        >
          {loading ? "Отправляем…" : "Отправить письмо ещё раз"}
        </button>
      </form>
      <p className="text-sm text-[var(--muted)]">
        <Link href="/login" className="font-semibold text-[var(--brand)]">
          Вернуться ко входу
        </Link>
      </p>
    </section>
  );
}

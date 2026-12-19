"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { PasswordField } from "@/components/PasswordField";

export default function RegisterPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [legalAccepted, setLegalAccepted] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password, legalAccepted }),
        signal: AbortSignal.timeout(20_000),
      });
      const data: unknown = await response.json().catch(() => null);

      if (!response.ok) {
        if (
          typeof data === "object" &&
          data !== null &&
          "emailPending" in data &&
          data.emailPending === true
        ) {
          router.push(
            `/verify-email?email=${encodeURIComponent(email)}&send=failed`,
          );
          return;
        }

        const message =
          typeof data === "object" &&
          data !== null &&
          "error" in data &&
          typeof data.error === "string"
            ? data.error
            : "Не удалось создать аккаунт. Попробуйте ещё раз.";
        setError(message);
        return;
      }

      router.push(`/verify-email?email=${encodeURIComponent(email)}`);
    } catch (requestError) {
      if (
        requestError instanceof DOMException &&
        requestError.name === "TimeoutError"
      ) {
        setError(
          "Сервер долго отвечает. Возможно, аккаунт уже создан: попробуйте войти и запросить письмо подтверждения повторно.",
        );
      } else {
        setError(
          "Не удалось связаться с сервером. Проверьте подключение и попробуйте ещё раз.",
        );
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="container max-w-md">
      <form onSubmit={submit} className="card-surface space-y-4 p-5">
        <h1 className="font-[family-name:var(--font-fraunces)] text-3xl">
          Регистрация
        </h1>
        <div className="field">
          <label htmlFor="name">Имя</label>
          <input
            id="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            minLength={2}
          />
        </div>
        <div className="field">
          <label htmlFor="email">Email</label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>
        <div className="field">
          <label htmlFor="password">Пароль</label>
          <PasswordField
            id="password"
            autoComplete="new-password"
            value={password}
            onChange={setPassword}
            required
            minLength={6}
          />
        </div>
        <label className="flex items-start gap-2 text-sm text-[var(--muted)]">
          <input
            type="checkbox"
            checked={legalAccepted}
            onChange={(event) => setLegalAccepted(event.target.checked)}
            required
            className="mt-1"
          />
          <span>
            Я принимаю{" "}
            <Link href="/terms" className="font-semibold text-[var(--brand)]">
              пользовательское соглашение
            </Link>{" "}
            и подтверждаю, что ознакомился(-ась) с{" "}
            <Link href="/privacy" className="font-semibold text-[var(--brand)]">
              политикой конфиденциальности
            </Link>
            .
          </span>
        </label>
        {error && (
          <p className="rounded-xl bg-[var(--danger-soft)] px-3 py-2 text-sm text-[var(--danger)]">
            {error}
          </p>
        )}
        <button type="submit" className="btn btn-primary w-full" disabled={loading}>
          {loading ? "Создаём…" : "Создать аккаунт"}
        </button>
        <p className="text-sm text-[var(--muted)]">
          Уже есть аккаунт?{" "}
          <Link href="/login" className="font-semibold text-[var(--brand)]">
            Войти
          </Link>
        </p>
      </form>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { PasswordField } from "@/components/PasswordField";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [verificationRequired, setVerificationRequired] = useState(false);
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();
    setLoading(false);
    if (!res.ok) {
      setError(data.error || "Ошибка входа");
      setVerificationRequired(data.code === "EMAIL_NOT_VERIFIED");
      return;
    }
    router.push(data.user?.role === "admin" ? "/admin" : "/dashboard");
    router.refresh();
  }

  return (
    <div className="container max-w-md">
      <form onSubmit={submit} className="card-surface space-y-4 p-5">
        <h1 className="font-[family-name:var(--font-fraunces)] text-3xl">Вход</h1>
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
            autoComplete="current-password"
            value={password}
            onChange={setPassword}
            required
          />
        </div>
        {error && (
          <p className="rounded-xl bg-[var(--danger-soft)] px-3 py-2 text-sm text-[var(--danger)]">
            {error}
          </p>
        )}
        {verificationRequired && (
          <Link
            href={`/verify-email?email=${encodeURIComponent(email)}`}
            className="text-sm font-semibold text-[var(--brand)]"
          >
            Отправить письмо подтверждения ещё раз
          </Link>
        )}
        <button type="submit" className="btn btn-primary w-full" disabled={loading}>
          {loading ? "Входим…" : "Войти"}
        </button>
        <p className="text-sm text-[var(--muted)]">
          Нет аккаунта?{" "}
          <Link href="/register" className="font-semibold text-[var(--brand)]">
            Регистрация
          </Link>
        </p>
      </form>
    </div>
  );
}

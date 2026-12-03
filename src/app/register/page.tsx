"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function RegisterPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    const res = await fetch("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email, password }),
    });
    const data = await res.json();
    setLoading(false);
    if (!res.ok) {
      if (data.emailPending) {
        router.push(
          `/verify-email?email=${encodeURIComponent(email)}&send=failed`,
        );
        return;
      }
      setError(data.error || "Ошибка регистрации");
      return;
    }
    router.push(`/verify-email?email=${encodeURIComponent(email)}`);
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
          <input
            id="password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={6}
          />
        </div>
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

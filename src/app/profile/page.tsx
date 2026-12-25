"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PasswordField } from "@/components/PasswordField";
import { WalletControl } from "@/components/WalletControl";
import { SITE_TIME_ZONE } from "@/lib/format";

type Profile = {
  id: number;
  name: string;
  email: string;
  role: "user" | "admin";
  createdAt: string;
};

export default function ProfilePage() {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [profileError, setProfileError] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [passwordNotice, setPasswordNotice] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadProfile() {
      try {
        const response = await fetch("/api/profile");
        if (response.status === 401) {
          router.replace("/login");
          return;
        }

        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.error || "Не удалось загрузить профиль.");
        }
        if (!cancelled) setProfile(data.profile);
      } catch (loadError) {
        if (!cancelled) {
          setProfileError(
            loadError instanceof Error
              ? loadError.message
              : "Не удалось загрузить профиль.",
          );
        }
      } finally {
        if (!cancelled) setLoadingProfile(false);
      }
    }

    void loadProfile();
    return () => {
      cancelled = true;
    };
  }, [router]);

  async function logout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  async function changePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordError("");
    setPasswordNotice("");

    if (!currentPassword) {
      setPasswordError("Введите текущий пароль.");
      return;
    }
    if (newPassword.length < 6) {
      setPasswordError("Новый пароль должен содержать не менее 6 символов.");
      return;
    }
    if (newPassword.length > 100) {
      setPasswordError("Новый пароль не должен превышать 100 символов.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("Новые пароли не совпадают.");
      return;
    }

    setSavingPassword(true);
    try {
      const response = await fetch("/api/profile/password", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await response.json();
      if (!response.ok) {
        setPasswordError(data.error || "Не удалось изменить пароль.");
        return;
      }

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordNotice("Пароль успешно изменён.");
    } catch {
      setPasswordError("Не удалось связаться с сервером. Попробуйте ещё раз.");
    } finally {
      setSavingPassword(false);
    }
  }

  if (loadingProfile) {
    return (
      <div className="container">
        <div className="skeleton h-40 w-full" />
      </div>
    );
  }

  if (profileError || !profile) {
    return (
      <div className="container">
        <p role="alert" className="text-sm text-[var(--danger)]">
          {profileError || "Не удалось загрузить профиль."}
        </p>
      </div>
    );
  }

  return (
    <div className="container max-w-3xl space-y-6">
      <section>
        <h1 className="font-[family-name:var(--font-fraunces)] text-3xl sm:text-4xl">
          Профиль
        </h1>
        <p className="mt-1 text-[var(--muted)]">
          Информация об аккаунте и настройки пароля.
        </p>
      </section>

      <section className="card-surface space-y-4 p-5">
        <h2 className="font-[family-name:var(--font-fraunces)] text-2xl">
          Информация о регистрации
        </h2>
        <dl className="grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-sm text-[var(--muted)]">Имя</dt>
            <dd className="font-semibold">{profile.name}</dd>
          </div>
          <div>
            <dt className="text-sm text-[var(--muted)]">Email</dt>
            <dd className="font-semibold">{profile.email}</dd>
          </div>
          <div>
            <dt className="text-sm text-[var(--muted)]">Дата регистрации (по Минску)</dt>
            <dd className="font-semibold">
              {new Date(profile.createdAt).toLocaleString("ru-RU", {
                timeZone: SITE_TIME_ZONE,
                dateStyle: "long",
                timeStyle: "short",
              })}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-[var(--muted)]">Тип аккаунта</dt>
            <dd className="font-semibold">
              {profile.role === "admin" ? "Администратор" : "Пользователь"}
            </dd>
          </div>
        </dl>
        <div className="flex flex-wrap gap-2">
          <Link href="/dashboard" className="btn btn-secondary inline-flex">
            Перейти в кабинет объявлений
          </Link>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={loggingOut}
            onClick={() => void logout()}
          >
            {loggingOut ? "Выходим…" : "Выйти"}
          </button>
        </div>
      </section>

      <WalletControl refresh={null} />

      <form
        onSubmit={changePassword}
        className="card-surface space-y-4 p-5"
      >
        <h2 className="font-[family-name:var(--font-fraunces)] text-2xl">
          Сменить пароль
        </h2>
        <div className="field">
          <label htmlFor="currentPassword">Текущий пароль</label>
          <PasswordField
            id="currentPassword"
            autoComplete="current-password"
            value={currentPassword}
            onChange={setCurrentPassword}
            required
          />
        </div>
        <div className="field">
          <label htmlFor="newPassword">Новый пароль</label>
          <PasswordField
            id="newPassword"
            autoComplete="new-password"
            value={newPassword}
            onChange={setNewPassword}
            minLength={6}
            maxLength={100}
            required
          />
        </div>
        <div className="field">
          <label htmlFor="confirmPassword">Повторите новый пароль</label>
          <PasswordField
            id="confirmPassword"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={setConfirmPassword}
            minLength={6}
            maxLength={100}
            required
          />
        </div>
        {passwordError && (
          <p
            role="alert"
            className="rounded-xl bg-[var(--danger-soft)] px-3 py-2 text-sm text-[var(--danger)]"
          >
            {passwordError}
          </p>
        )}
        {passwordNotice && (
          <p
            role="status"
            className="rounded-xl bg-[var(--ok-soft)] px-3 py-2 text-sm text-[var(--ok)]"
          >
            {passwordNotice}
          </p>
        )}
        <button
          type="submit"
          className="btn btn-primary"
          disabled={savingPassword}
        >
          {savingPassword ? "Сохраняем…" : "Сменить пароль"}
        </button>
      </form>
    </div>
  );
}

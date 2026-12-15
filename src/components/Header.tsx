"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { fetchSessionUser } from "@/lib/client-session";
import { readJsonResponse } from "@/lib/client-json";
import { formatServicePrice } from "@/lib/paid-service-pricing";
import { PUBLIC_HEADER_LINKS } from "@/lib/header-links";
import type { SessionUser } from "@/lib/types";

const TELEGRAM_CHANNEL_URL = "https://t.me/leadsbuysell_ru";

export function Header() {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [menuPath, setMenuPath] = useState<string | null>(null);
  const [pendingNotice, setPendingNotice] = useState<{
    adminId: number;
    count: number;
    error: string | null;
  } | null>(null);
  const [walletBalanceMinor, setWalletBalanceMinor] = useState<number | null>(null);
  const adminId = user?.role === "admin" ? user.id : null;
  const currentAdminNotice =
    adminId !== null && pendingNotice?.adminId === adminId
      ? pendingNotice
      : null;
  const menuOpen = menuPath === pathname;

  useEffect(() => {
    const savedTheme = localStorage.getItem("leadsbuysell-theme");
    if (savedTheme === "light" || savedTheme === "dark") {
      document.documentElement.dataset.theme = savedTheme;
    }

    let active = true;
    void fetchSessionUser().then((currentUser) => {
      if (active) setUser(currentUser);
    });
    return () => { active = false; };
  }, [pathname]);

  useEffect(() => {
    if (user?.id == null) {
      return;
    }

    let active = true;
    let requestInProgress = false;

    async function refreshWalletBalance() {
      if (!active || requestInProgress || document.visibilityState !== "visible") return;
      requestInProgress = true;
      try {
        const response = await fetch("/api/wallet", { cache: "no-store" });
        const data = await response.json();
        if (!response.ok) throw new Error("Не удалось загрузить баланс кошелька");
        if (
          active &&
          typeof data === "object" &&
          data !== null &&
          typeof data.balanceMinor === "number"
        ) {
          setWalletBalanceMinor(data.balanceMinor);
        }
      } catch {
        if (active) setWalletBalanceMinor(null);
      } finally {
        requestInProgress = false;
      }
    }

    void refreshWalletBalance();
    const intervalId = window.setInterval(() => {
      void refreshWalletBalance();
    }, 30_000);
    document.addEventListener("visibilitychange", refreshWalletBalance);
    window.addEventListener("focus", refreshWalletBalance);

    return () => {
      active = false;
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", refreshWalletBalance);
      window.removeEventListener("focus", refreshWalletBalance);
    };
  }, [user?.id, pathname]);

  useEffect(() => {
    if (user?.id == null) return;

    let active = true;
    let requestInProgress = false;

    async function updateActivity() {
      if (
        !active ||
        requestInProgress ||
        document.visibilityState !== "visible"
      ) {
        return;
      }

      requestInProgress = true;
      try {
        const response = await fetch("/api/auth/activity", { method: "POST" });
        if (!response.ok && response.status !== 401) {
          console.error("Не удалось обновить статус активности", response.status);
        }
      } catch (error) {
        console.error("Не удалось обновить статус активности", error);
      } finally {
        requestInProgress = false;
      }
    }

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") void updateActivity();
    };

    void updateActivity();
    const intervalId = window.setInterval(() => {
      void updateActivity();
    }, 60_000);
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("focus", onVisibilityChange);

    return () => {
      active = false;
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("focus", onVisibilityChange);
    };
  }, [user?.id]);

  useEffect(() => {
    if (adminId === null) return;
    const currentAdminId = adminId;

    let active = true;
    let requestInProgress = false;

    async function refreshPendingCount() {
      if (requestInProgress) return;
      requestInProgress = true;
      try {
        const response = await fetch(
          "/api/admin/listings?status=pending&limit=1",
        );
        if (!response.ok) {
          throw new Error("Не удалось обновить счётчик модерации");
        }
        const data = await readJsonResponse(response);
        if (
          typeof data !== "object" ||
          data === null ||
          !("total" in data) ||
          typeof data.total !== "number"
        ) {
          throw new Error("Не удалось получить количество объявлений");
        }
        if (active) {
          setPendingNotice({
            adminId: currentAdminId,
            count: data.total,
            error: null,
          });
        }
      } catch (error) {
        if (active) {
          setPendingNotice({
            adminId: currentAdminId,
            count: 0,
            error:
              error instanceof Error
                ? error.message
                : "Не удалось обновить счётчик модерации",
          });
        }
      } finally {
        requestInProgress = false;
      }
    }

    void refreshPendingCount();
    const intervalId = window.setInterval(() => {
      void refreshPendingCount();
    }, 30_000);

    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [adminId]);

  function toggleTheme() {
    const nextTheme =
      document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = nextTheme;
    localStorage.setItem("leadsbuysell-theme", nextTheme);
  }

  async function logout() {
    setMenuPath(null);
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setWalletBalanceMinor(null);
    router.push("/");
    router.refresh();
  }

  const links = [
    ...PUBLIC_HEADER_LINKS,
    ...(user
      ? [
          { href: "/dashboard", label: "Кабинет объявлений" },
        ]
      : []),
    ...(user?.role === "admin" ? [{ href: "/admin", label: "Админка" }] : []),
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--line)] bg-[var(--header-bg)] backdrop-blur">
      <div className="container flex min-h-16 items-center justify-between gap-3 py-2">
        <Link href="/" className="flex items-center gap-2">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--brand)] text-sm font-bold text-[var(--brand-mark)]">
            LBS
          </span>
          <span className="font-[family-name:var(--font-fraunces)] text-lg font-semibold tracking-tight text-[var(--brand-name)]">
            LeadsBuySell
          </span>
        </Link>

        <nav className="hidden items-center gap-1 lg:flex">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={`rounded-xl px-3 py-2 text-sm font-semibold ${
                pathname === link.href
                  ? "bg-[var(--brand-soft)] text-[var(--brand-dark)]"
                  : "text-[var(--muted)] hover:bg-[var(--hover-bg)]"
              }`}
            >
              {link.label}
              {link.href === "/admin" &&
                currentAdminNotice &&
                (currentAdminNotice.error ? (
                  <span
                    className="ml-2 text-xs font-semibold text-[var(--danger)]"
                    role="alert"
                  >
                    Не удалось обновить счётчик
                  </span>
                ) : (
                  currentAdminNotice.count > 0 && (
                    <span
                      className="ml-2 inline-flex min-w-6 items-center justify-center rounded-full bg-[var(--danger)] px-2 py-0.5 text-xs font-bold text-white"
                      aria-live="polite"
                      aria-label={`Ожидают одобрения: ${currentAdminNotice.count}`}
                    >
                      {currentAdminNotice.count}
                    </span>
                  )
                ))}
            </Link>
          ))}
          <a
            href={TELEGRAM_CHANNEL_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Telegram-канал LeadsBuySell"
            className="telegram-link rounded-xl px-3 py-2 text-sm font-semibold hover:bg-[var(--hover-bg)]"
          >
            Telegram
          </a>
        </nav>

        <div className="hidden items-center gap-2 lg:flex">
          {user ? (
            <>
              <Link
                href="/profile"
                aria-label={`Профиль: ${user.name}`}
                aria-current={pathname === "/profile" ? "page" : undefined}
                title="Открыть профиль"
                className={`flex max-w-[220px] items-center gap-2 rounded-xl px-2 py-2 text-sm ${
                  pathname === "/profile"
                    ? "bg-[var(--brand-soft)] text-[var(--brand-dark)]"
                    : "text-[var(--muted)] hover:bg-[var(--hover-bg)] hover:text-[var(--brand)]"
                }`}
              >
                <span className="max-w-[100px] truncate xl:max-w-[130px]">{user.name}</span>
                {walletBalanceMinor !== null && (
                  <span className="whitespace-nowrap font-semibold text-[var(--brand-name)]">
                    {formatServicePrice(walletBalanceMinor)} USD
                  </span>
                )}
              </Link>
              <button type="button" className="btn btn-secondary" onClick={logout}>
                Выйти
              </button>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="btn btn-secondary"
              >
                Войти
              </Link>
              <Link href="/register" className="btn btn-primary">
                Регистрация
              </Link>
            </>
          )}
        </div>
        <button
          type="button"
          className="btn btn-secondary flex h-11 shrink-0 items-center gap-2 px-3"
          aria-label="Переключить светлую или тёмную тему"
          title="Переключить тему"
          onClick={toggleTheme}
        >
          <svg
            aria-hidden="true"
            className="h-5 w-5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z" />
          </svg>
          <span className="sr-only">Тема</span>
        </button>
        <button
          type="button"
          className="btn btn-secondary flex h-11 w-11 items-center justify-center p-0 lg:!hidden"
          aria-label={menuOpen ? "Закрыть навигацию" : "Открыть навигацию"}
          aria-expanded={menuOpen}
          aria-controls="mobile-navigation"
          onClick={() => setMenuPath(menuOpen ? null : pathname)}
        >
          <svg
            aria-hidden="true"
            className="h-5 w-5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          >
            {menuOpen ? (
              <path d="M6 6l12 12M18 6L6 18" />
            ) : (
              <path d="M4 6h16M4 12h16M4 18h16" />
            )}
          </svg>
        </button>
      </div>

      <noscript>
        <nav aria-label="Основная навигация" className="container flex flex-wrap gap-1 pb-2 lg:hidden">
          {PUBLIC_HEADER_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="rounded-xl px-3 py-2 text-sm font-semibold text-[var(--muted)] hover:bg-[var(--hover-bg)]"
            >
              {link.label}
            </Link>
          ))}
        </nav>
      </noscript>

      {menuOpen && (
        <div
          id="mobile-navigation"
          className="border-t border-[var(--line)] bg-[var(--bg-elevated)] lg:hidden"
        >
          <nav
            aria-label="Основная навигация"
            className="container flex flex-col gap-1 py-3"
          >
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className={`rounded-xl px-3 py-3 text-sm font-semibold ${
                  pathname === link.href
                    ? "bg-[var(--brand-soft)] text-[var(--brand-dark)]"
                    : "text-[var(--muted)] hover:bg-[var(--hover-bg)]"
                }`}
                onClick={() => setMenuPath(null)}
              >
                {link.label}
                {link.href === "/admin" &&
                  currentAdminNotice &&
                  (currentAdminNotice.error ? (
                    <span
                      className="ml-2 text-xs font-semibold text-[var(--danger)]"
                      role="alert"
                    >
                      Не удалось обновить счётчик
                    </span>
                  ) : (
                    currentAdminNotice.count > 0 && (
                      <span
                        className="ml-2 inline-flex min-w-6 items-center justify-center rounded-full bg-[var(--danger)] px-2 py-0.5 text-xs font-bold text-white"
                        aria-live="polite"
                        aria-label={`Ожидают одобрения: ${currentAdminNotice.count}`}
                      >
                        {currentAdminNotice.count}
                      </span>
                    )
                  ))}
              </Link>
            ))}
            <a
              href={TELEGRAM_CHANNEL_URL}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Telegram-канал LeadsBuySell"
              className="telegram-link rounded-xl px-3 py-3 text-sm font-semibold hover:bg-[var(--hover-bg)]"
              onClick={() => setMenuPath(null)}
            >
              Telegram
            </a>
            {user ? (
              <>
                <Link
                  href="/profile"
                  aria-label={`Профиль: ${user.name}`}
                  aria-current={pathname === "/profile" ? "page" : undefined}
                  className={`rounded-xl px-3 py-3 text-sm font-semibold ${
                    pathname === "/profile"
                      ? "bg-[var(--brand-soft)] text-[var(--brand-dark)]"
                      : "text-[var(--muted)] hover:bg-[var(--hover-bg)]"
                  }`}
                  onClick={() => setMenuPath(null)}
                >
                  <span className="flex items-center justify-between gap-3">
                    <span>{user.name}</span>
                    {walletBalanceMinor !== null && (
                      <span className="whitespace-nowrap font-semibold text-[var(--brand-name)]">
                        {formatServicePrice(walletBalanceMinor)} USD
                      </span>
                    )}
                  </span>
                </Link>
                <button
                  type="button"
                  className="btn btn-secondary mt-2"
                  onClick={logout}
                >
                  Выйти
                </button>
              </>
            ) : (
              <div className="mt-2 grid grid-cols-2 gap-2">
                <Link
                  href="/login"
                  className="btn btn-secondary"
                  onClick={() => setMenuPath(null)}
                >
                  Войти
                </Link>
                <Link
                  href="/register"
                  className="btn btn-primary"
                  onClick={() => setMenuPath(null)}
                >
                  Регистрация
                </Link>
              </div>
            )}
          </nav>
        </div>
      )}
    </header>
  );
}

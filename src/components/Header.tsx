"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { fetchSessionUser } from "@/lib/client-session";
import { readJsonResponse } from "@/lib/client-json";
import { formatServicePrice } from "@/lib/paid-service-pricing";
import { PUBLIC_HEADER_LINKS } from "@/lib/header-links";
import type { SessionUser } from "@/lib/types";

const TELEGRAM_CHANNEL_URL = "https://t.me/leadsbuysell_ru";

type ModerationNoticeItem = {
  id: number;
  title: string;
  status: "approved" | "rejected";
  rejectionReason: string | null;
  moderatedAt: string;
};

/** Колокольчик с решениями модерации: зелёные — одобрено, красные — отклонено. */
function ModerationBell({
  approved,
  rejected,
  items,
  open,
  onToggle,
  onClose,
}: {
  approved: number;
  rejected: number;
  items: ModerationNoticeItem[];
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
}) {
  const total = approved + rejected;
  const containerRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent) {
      if (!containerRef.current?.contains(event.target as Node)) onClose();
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  if (total <= 0) return null;
  return (
    <span
      className="absolute right-1.5 top-1/2 -mt-2 inline-flex"
      ref={containerRef}
    >
      <span
        role="button"
        tabIndex={0}
        className="relative inline-flex cursor-pointer items-center justify-center"
        aria-label={`Уведомления модерации: ${total}`}
        aria-expanded={open}
        aria-haspopup="true"
        onClick={(event) => {
          // Колокольчик живёт внутри ссылки: не даём ей сработать.
          event.preventDefault();
          event.stopPropagation();
          onToggle();
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            event.stopPropagation();
            onToggle();
          }
        }}
      >
        <svg
          aria-hidden="true"
          className="h-4 w-4"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.7 21a2 2 0 0 1-3.4 0" />
        </svg>
        <span
          className={`notice-badge notice-badge--compact absolute -right-1.5 -top-1.5 !ml-0 ${
            rejected > 0 ? "notice-badge--rejected" : "notice-badge--approved"
          }`}
          aria-hidden="true"
        >
          {total}
        </span>
      </span>
      {open && (
        <span
          className="card-surface notice-menu space-y-2 p-3 shadow-lg"
          role="dialog"
          aria-label="Решения модерации"
        >
          <span className="block text-sm font-semibold">Решения модерации</span>
          <span className="block max-h-80 space-y-2 overflow-y-auto">
            {items.map((item) => (
              <span
                key={item.id}
                className="block space-y-1 border-b border-[var(--line)] pb-2 last:border-0 last:pb-0"
              >
                <span className="flex items-start gap-2">
                  <span
                    className={`notice-badge !ml-0 shrink-0 ${
                      item.status === "approved"
                        ? "notice-badge--approved"
                        : "notice-badge--rejected"
                    }`}
                  >
                    {item.status === "approved" ? "Одобрено" : "Отклонено"}
                  </span>
                  <Link
                    href={`/listings/${item.id}`}
                    className="text-sm font-medium hover:underline"
                    onClick={onClose}
                  >
                    {item.title}
                  </Link>
                </span>
                {item.status === "rejected" && (
                  <span className="block text-xs text-[var(--danger)]">
                    Причина: {item.rejectionReason || "не указана"}
                  </span>
                )}
              </span>
            ))}
          </span>
          <Link
            href="/dashboard"
            className="btn btn-secondary w-full"
            onClick={onClose}
          >
            Открыть кабинет
          </Link>
        </span>
      )}
    </span>
  );
}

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
  const [moderationNotice, setModerationNotice] = useState<{
    userId: number;
    approved: number;
    rejected: number;
    items: ModerationNoticeItem[];
  } | null>(null);
  const [moderationOpen, setModerationOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const profileMenuRef = useRef<HTMLSpanElement>(null);
  // Пока меню открыто, опрос не должен перерисовывать список: иначе
  // после отметки «прочитано» он опустеет прямо под курсором.
  const moderationOpenRef = useRef(false);
  const adminId = user?.role === "admin" ? user.id : null;
  const currentAdminNotice =
    adminId !== null && pendingNotice?.adminId === adminId
      ? pendingNotice
      : null;
  const currentModerationNotice =
    user?.id != null && moderationNotice?.userId === user.id
      ? moderationNotice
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
    if (!profileMenuOpen) return;
    function onPointerDown(event: MouseEvent) {
      if (!profileMenuRef.current?.contains(event.target as Node)) {
        setProfileMenuOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setProfileMenuOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [profileMenuOpen]);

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
    const userId = user?.id;
    if (userId == null) return;
    const currentUserId = userId;

    let active = true;
    let requestInProgress = false;

    async function refreshModerationNotice() {
      if (
        !active ||
        requestInProgress ||
        moderationOpenRef.current ||
        document.visibilityState !== "visible"
      ) {
        return;
      }
      requestInProgress = true;
      try {
        const response = await fetch("/api/moderation-notices", {
          cache: "no-store",
        });
        if (!response.ok) throw new Error("Не удалось обновить уведомления");
        const data = await readJsonResponse(response);
        if (
          active &&
          typeof data === "object" &&
          data !== null &&
          "approved" in data &&
          "rejected" in data &&
          "items" in data &&
          typeof data.approved === "number" &&
          typeof data.rejected === "number" &&
          Array.isArray(data.items)
        ) {
          setModerationNotice({
            userId: currentUserId,
            approved: data.approved,
            rejected: data.rejected,
            items: data.items as ModerationNoticeItem[],
          });
        }
      } catch {
        if (active) setModerationNotice(null);
      } finally {
        requestInProgress = false;
      }
    }

    void refreshModerationNotice();
    const intervalId = window.setInterval(() => {
      void refreshModerationNotice();
    }, 30_000);
    document.addEventListener("visibilitychange", refreshModerationNotice);
    window.addEventListener("focus", refreshModerationNotice);

    return () => {
      active = false;
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", refreshModerationNotice);
      window.removeEventListener("focus", refreshModerationNotice);
    };
  }, [user?.id, pathname]);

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

  function openModerationMenu() {
    moderationOpenRef.current = true;
    setModerationOpen(true);
    // Открытие колокольчика считается прочтением всех уведомлений.
    void fetch("/api/moderation-notices", { method: "POST" }).catch(() => {});
  }

  function closeModerationMenu() {
    moderationOpenRef.current = false;
    setModerationOpen(false);
    // Список показан — убираем значок до следующего решения модерации.
    setModerationNotice(null);
  }

  async function logout() {
    setMenuPath(null);
    setProfileMenuOpen(false);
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
          {links.map((link) => {
            const showBell =
              link.href === "/dashboard" && currentModerationNotice !== null;
            return (
              <span key={link.href} className="relative inline-flex">
                <Link
                  href={link.href}
                  className={`rounded-xl px-3 py-2 text-sm font-semibold ${
                    showBell ? "pr-7" : ""
                  } ${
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
                {showBell && (
                  <ModerationBell
                    approved={currentModerationNotice.approved}
                    rejected={currentModerationNotice.rejected}
                    items={currentModerationNotice.items}
                    open={moderationOpen}
                    onToggle={() =>
                      moderationOpen
                        ? closeModerationMenu()
                        : openModerationMenu()
                    }
                    onClose={closeModerationMenu}
                  />
                )}
              </span>
            );
          })}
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
            <span
              ref={profileMenuRef}
              className="relative inline-flex"
              onMouseEnter={() => setProfileMenuOpen(true)}
              onMouseLeave={() => setProfileMenuOpen(false)}
            >
              <span
                className={`flex max-w-[220px] items-center gap-2 rounded-xl px-2 py-2 text-sm ${
                  pathname === "/profile"
                    ? "bg-[var(--brand-soft)] text-[var(--brand-dark)]"
                    : "text-[var(--muted)] hover:bg-[var(--hover-bg)] hover:text-[var(--brand)]"
                }`}
              >
                <Link
                  href="/profile"
                  aria-label={`Профиль: ${user.name}`}
                  aria-current={pathname === "/profile" ? "page" : undefined}
                  aria-expanded={profileMenuOpen}
                  aria-haspopup="true"
                  title="Открыть профиль"
                  className="max-w-[100px] truncate hover:underline xl:max-w-[130px]"
                >
                  {user.name}
                </Link>
                {walletBalanceMinor !== null && (
                  <Link
                    href="/profile#wallet"
                    title="Открыть кошелёк"
                    className="whitespace-nowrap font-semibold text-[var(--brand-name)] hover:underline"
                  >
                    {formatServicePrice(walletBalanceMinor)} USD
                  </Link>
                )}
              </span>
              {profileMenuOpen && (
                <span
                  className="card-surface notice-menu profile-menu space-y-1 p-2 shadow-lg"
                  role="menu"
                  aria-label="Меню профиля"
                >
                  <Link
                    href="/profile"
                    role="menuitem"
                    className="block rounded-lg px-3 py-2 text-sm font-semibold hover:bg-[var(--hover-bg)]"
                    onClick={() => setProfileMenuOpen(false)}
                  >
                    Профиль
                  </Link>
                  <Link
                    href="/profile#wallet"
                    role="menuitem"
                    className="block rounded-lg px-3 py-2 text-sm font-semibold hover:bg-[var(--hover-bg)]"
                    onClick={() => setProfileMenuOpen(false)}
                  >
                    Кошелёк
                  </Link>
                  <Link
                    href="/dashboard"
                    role="menuitem"
                    className="block rounded-lg px-3 py-2 text-sm font-semibold hover:bg-[var(--hover-bg)]"
                    onClick={() => setProfileMenuOpen(false)}
                  >
                    Кабинет объявлений
                  </Link>
                  <button
                    type="button"
                    role="menuitem"
                    className="block w-full rounded-lg px-3 py-2 text-left text-sm font-semibold text-[var(--danger)] hover:bg-[var(--hover-bg)]"
                    onClick={() => void logout()}
                  >
                    Выйти
                  </button>
                </span>
              )}
            </span>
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
            {links.map((link) => {
              const showBell =
                link.href === "/dashboard" && currentModerationNotice !== null;
              return (
                <span key={link.href} className="relative flex">
                  <Link
                    href={link.href}
                    className={`flex-1 rounded-xl px-3 py-3 text-sm font-semibold ${
                      showBell ? "pr-9" : ""
                    } ${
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
                  {showBell && (
                    <ModerationBell
                      approved={currentModerationNotice.approved}
                      rejected={currentModerationNotice.rejected}
                      items={currentModerationNotice.items}
                      open={moderationOpen}
                      onToggle={() =>
                        moderationOpen
                          ? closeModerationMenu()
                          : openModerationMenu()
                      }
                      onClose={closeModerationMenu}
                    />
                  )}
                </span>
              );
            })}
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
                <span className="flex items-center gap-2">
                  <Link
                    href="/profile"
                    aria-label={`Профиль: ${user.name}`}
                    aria-current={pathname === "/profile" ? "page" : undefined}
                    className={`flex-1 rounded-xl px-3 py-3 text-sm font-semibold ${
                      pathname === "/profile"
                        ? "bg-[var(--brand-soft)] text-[var(--brand-dark)]"
                        : "text-[var(--muted)] hover:bg-[var(--hover-bg)]"
                    }`}
                    onClick={() => setMenuPath(null)}
                  >
                    {user.name}
                  </Link>
                  {walletBalanceMinor !== null && (
                    <Link
                      href="/profile#wallet"
                      title="Открыть кошелёк"
                      className="whitespace-nowrap rounded-xl px-3 py-3 text-sm font-semibold text-[var(--brand-name)] hover:bg-[var(--hover-bg)]"
                      onClick={() => setMenuPath(null)}
                    >
                      {formatServicePrice(walletBalanceMinor)} USD
                    </Link>
                  )}
                </span>
                <Link
                  href="/profile#wallet"
                  className="rounded-xl px-3 py-3 text-sm font-semibold text-[var(--muted)] hover:bg-[var(--hover-bg)]"
                  onClick={() => setMenuPath(null)}
                >
                  Кошелёк
                </Link>
                <button
                  type="button"
                  className="btn btn-secondary mt-2"
                  onClick={() => void logout()}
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

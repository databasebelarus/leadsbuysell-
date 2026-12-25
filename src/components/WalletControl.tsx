"use client";

import { useCallback, useEffect, useState } from "react";
import { formatDateTime } from "@/lib/format";
import { formatServicePrice, parseServicePrice } from "@/lib/paid-service-pricing";

type WalletTopup = {
  id: string;
  amountMinor: number;
  status: "creating" | "pending" | "review";
  paymentUrl: string | null;
  expiresAt: string | null;
};

type WalletData = {
  enabled: boolean;
  balanceMinor: number;
  topups: WalletTopup[];
  transactions: { id: string; kind: "topup" | "placement" | "bump"; amountMinor: number; balanceAfterMinor: number; listingId: number | null; createdAt: string }[];
};

export function WalletTopupRow({ order, now, busy, onRetry, onClockUpdate }: {
  order: WalletTopup;
  now: number | null;
  busy: boolean;
  onRetry: () => void;
  onClockUpdate: (time: number) => void;
}) {
  const expiresAt = order.expiresAt ? Date.parse(order.expiresAt) : NaN;
  const remaining = now === null || !Number.isFinite(expiresAt) ? null : Math.max(0, Math.ceil((expiresAt - now) / 1000));

  return (
    <div className="text-sm">
      Пополнение {formatServicePrice(order.amountMinor)} USD:{" "}
      {order.status === "review" ? "требует проверки администратором" :
        order.status === "creating" ? <>
          счёт подготавливается
          <button type="button" className="btn btn-sm btn-secondary ml-2" disabled={busy} onClick={onRetry}>Повторить запрос</button>
        </> : !Number.isFinite(expiresAt) ? "срок оплаты недоступен, обратитесь к администратору" :
          remaining === null ? "проверяем срок оплаты" :
            remaining === 0 ? "срок оплаты истёк. Если вы уже оплатили счёт, дождитесь обработки платежа" : <>
              Осталось {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, "0")}
              {order.paymentUrl && <a
                href={order.paymentUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-sm btn-success ml-2"
                onClick={(event) => {
                  const currentTime = Date.now();
                  if (currentTime >= expiresAt) event.preventDefault();
                  onClockUpdate(currentTime);
                }}
              >
                Перейти к оплате
              </a>}
              {!order.paymentUrl && " — ссылка на оплату недоступна, обратитесь к администратору"}
            </>}
    </div>
  );
}

export function WalletControl({ refresh }: { refresh: number | null }) {
  const [wallet, setWallet] = useState<WalletData | null>(null);
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState<number | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/wallet", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Не удалось загрузить кошелёк");
      setWallet(data);
      setError("");
    } catch (error) {
      setError(error instanceof Error ? error.message : "Не удалось загрузить кошелёк");
    }
  }, []);

  useEffect(() => { void Promise.resolve().then(load); }, [load, refresh]);
  useEffect(() => {
    function scrollToWallet() {
      if (window.location.hash !== "#wallet") return;
      document.getElementById("wallet")?.scrollIntoView({ block: "start" });
    }
    // Секция появляется только после загрузки данных, поэтому скроллим и по hashchange.
    if (wallet) scrollToWallet();
    window.addEventListener("hashchange", scrollToWallet);
    return () => window.removeEventListener("hashchange", scrollToWallet);
  }, [wallet]);
  useEffect(() => {
    const updateClock = () => setNow(Date.now());
    const initial = setTimeout(updateClock, 0);
    const interval = setInterval(updateClock, 1000);
    document.addEventListener("visibilitychange", updateClock);
    return () => {
      clearTimeout(initial);
      clearInterval(interval);
      document.removeEventListener("visibilitychange", updateClock);
    };
  }, []);

  async function createTopup(minor: number, existingId?: string) {
    const key = `test-wallet-topup-${minor}`;
    setBusy(true);
    setError("");
    try {
      const id = existingId ?? sessionStorage.getItem(key) ?? crypto.randomUUID();
      if (!existingId) sessionStorage.setItem(key, id);
      const response = await fetch("/api/wallet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, amountMinor: minor }),
      });
      const data = await response.json();
      if (!response.ok) {
        if (!existingId) sessionStorage.removeItem(key);
        throw new Error(
          typeof data?.error === "string" && data.error
            ? data.error
            : "Не удалось создать счёт",
        );
      }
      if (sessionStorage.getItem(key) === id) sessionStorage.removeItem(key);
      setAmount("");
      await load();
    } catch (error) {
      await load();
      setError(error instanceof Error ? error.message : "Не удалось создать счёт");
    } finally {
      setBusy(false);
    }
  }

  function submit() {
    const minor = parseServicePrice(amount.trim());
    if (minor == null) {
      setError("Введите сумму от 0.01 до 1000000.00 USD с точностью до цента");
      return;
    }
    void createTopup(minor);
  }

  if (!wallet && !error) return null;
  return (
    <section id="wallet" className="card-surface scroll-mt-24 space-y-3 p-5">
      <h2 className="font-[family-name:var(--font-fraunces)] text-2xl">Кошелёк</h2>
      {wallet && <>
        <p>Баланс: <strong>{formatServicePrice(wallet.balanceMinor)} USD</strong></p>
        <p className="text-sm text-[var(--muted)]">Пополнение в USDT — доступны разные сети пополнения. При проблемах с платежами обращайтесь в поддержку. Вывод с площадки осуществляется в ручном режиме: для вывода свяжитесь с администрацией площадки.</p>
        {!wallet.enabled && (
          <p role="status" className="rounded-xl bg-[var(--warn-soft)] px-3 py-2 text-sm text-[var(--warn)]">
            Пополнение временно недоступно
          </p>
        )}
        <div className="flex flex-wrap items-end gap-2">
          <label className="field">
            <span>Сумма пополнения в USD</span>
            <input type="text" inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} disabled={!wallet.enabled || busy} placeholder="10.00" className="rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] p-3" />
          </label>
          <button type="button" className="btn btn-primary" disabled={!wallet.enabled || busy} onClick={submit}>{busy ? "Подождите…" : "Пополнить"}</button>
        </div>
        {wallet.topups.map((order) => <WalletTopupRow
          key={order.id}
          order={order}
          now={now}
          busy={busy}
          onRetry={() => void createTopup(order.amountMinor, order.id)}
          onClockUpdate={setNow}
        />)}
        {wallet.transactions.length > 0 && <details>
          <summary className="cursor-pointer">История операций (последние 100)</summary>
          <ul className="mt-2 space-y-1 text-sm">
            {wallet.transactions.map((item) => <li key={item.id}>
              {formatDateTime(item.createdAt)} · {item.kind === "topup" ? "Пополнение" : item.kind === "placement" ? "Рекламный блок" : "Платный UP"}
              {item.listingId !== null && ` #${item.listingId}`} · {item.amountMinor > 0 ? "+" : "−"}{formatServicePrice(Math.abs(item.amountMinor))} USD · баланс {formatServicePrice(item.balanceAfterMinor)} USD
            </li>)}
          </ul>
        </details>}
      </>}
      {error && <p role="alert" className="text-sm text-[var(--danger)]">{error}</p>}
    </section>
  );
}

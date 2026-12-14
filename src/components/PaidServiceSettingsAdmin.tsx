"use client";

import { useEffect, useState } from "react";
import { formatServicePrice, type PaidServiceCurrency } from "@/lib/paid-service-pricing";

type AdminOrder = {
  id: string;
  userId: number;
  listingId: number;
  service: "placement" | "bump";
  status: "creating" | "pending" | "paid" | "review";
  amountMinor: number;
  currency: string;
};

export function PaidServiceSettingsAdmin() {
  const [currency, setCurrency] = useState<PaidServiceCurrency>("USD");
  const [placementPrice, setPlacementPrice] = useState("");
  const [bumpPrice, setBumpPrice] = useState("");
  const [placementSlots, setPlacementSlots] = useState("");
  const [usedSlots, setUsedSlots] = useState(0);
  const [walletTopupsEnabled, setWalletTopupsEnabled] = useState(true);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [closingTopupId, setClosingTopupId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [topupMessage, setTopupMessage] = useState("");
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [topups, setTopups] = useState<{ id: string; userId: number; status: string; amountMinor: number }[]>([]);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const response = await fetch("/api/admin/paid-services", { cache: "no-store" });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Не удалось загрузить цены");
        if (active) {
          setCurrency(data.currency);
          setPlacementPrice(data.placementPrice);
          setBumpPrice(data.bumpPrice);
          setPlacementSlots(data.placementSlots ?? "");
          setUsedSlots(typeof data.usedSlots === "number" ? data.usedSlots : 0);
          setWalletTopupsEnabled(data.walletTopupsEnabled !== false);
          setOrders(data.orders);
          setTopups(data.topups);
          setLoaded(true);
        }
      } catch (error) {
        if (active) setMessage(error instanceof Error ? error.message : "Не удалось загрузить цены");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, []);

  async function save() {
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/paid-services", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currency,
          placementPrice,
          bumpPrice,
          placementSlots,
          walletTopupsEnabled,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Не удалось сохранить цены");
      setMessage("Цены сохранены");
      const refreshed = await fetch("/api/admin/paid-services", { cache: "no-store" });
      if (refreshed.ok) {
        const fresh = await refreshed.json();
        setUsedSlots(typeof fresh.usedSlots === "number" ? fresh.usedSlots : 0);
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Не удалось сохранить цены");
    } finally {
      setSaving(false);
    }
  }

  async function closeTopup(id: string) {
    if (!confirm(`Счёт ${id}: вы проверили в GMPay поступления и убедились, что оплата отсутствует? Сайт повторно проверит статус счёта. Закрытие на сайте не отменяет счёт в GMPay.`)) return;
    setClosingTopupId(id);
    setTopupMessage("");
    try {
      const response = await fetch(`/api/admin/wallet-topups/${encodeURIComponent(id)}/close`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmed: true }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Не удалось закрыть счёт");
      setTopups((current) => current.filter((topup) => topup.id !== id));
      setTopupMessage("Счёт закрыт на сайте");
    } catch (error) {
      setTopupMessage(error instanceof Error ? error.message : "Не удалось закрыть счёт");
    } finally {
      setClosingTopupId(null);
    }
  }

  return (
    <section className="card-surface max-w-3xl space-y-4 p-5">
      <h2 className="font-[family-name:var(--font-fraunces)] text-2xl">Цены платных услуг</h2>
      <p className="text-sm text-[var(--muted)]">
        Пустое поле отключает продажу услуги. Сейчас цены задаются только в USD;
        услуги оплачиваются с кошелька. Пополнение — в USDT.
      </p>
      <label className="field">
        <span>Валюта цен</span>
        <select value={currency} onChange={(event) => {
          if (event.target.value === "USD") {
            if (currency !== "USD") {
              setPlacementPrice("");
              setBumpPrice("");
            }
            setCurrency("USD");
          }
        }} disabled={loading || saving} className="rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] p-3">
          {currency !== "USD" && <option value={currency}>{currency} — недоступно для кошелька</option>}
          <option value="USD">USD</option>
        </select>
      </label>
      {currency !== "USD" && <p className="text-sm">При выборе USD введите цены заново: автоматической конвертации нет.</p>}
      <label className="field">
        <span>Размещение на главной на 10 дней</span>
        <input type="text" inputMode="decimal" value={placementPrice} onChange={(event) => setPlacementPrice(event.target.value)} disabled={loading || saving} placeholder="Например, 10.00" className="rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] p-3" />
      </label>
      <label className="field">
        <span>Платный UP</span>
        <input type="text" inputMode="decimal" value={bumpPrice} onChange={(event) => setBumpPrice(event.target.value)} disabled={loading || saving} placeholder="Например, 1.00" className="rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] p-3" />
      </label>
      <label className="field">
        <span>Мест в рекламном блоке</span>
        <input type="text" inputMode="numeric" value={placementSlots} onChange={(event) => setPlacementSlots(event.target.value)} disabled={loading || saving} placeholder="Например, 6" className="rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] p-3" />
      </label>
      <label className="flex items-center gap-3">
        <input
          type="checkbox"
          checked={walletTopupsEnabled}
          onChange={(event) => setWalletTopupsEnabled(event.target.checked)}
          disabled={loading || saving}
          className="h-5 w-5"
        />
        <span>
          <strong>Пополнение кошелька</strong>
          <span className="block text-sm text-[var(--muted)]">
            При отключении пользователи не смогут создавать новые счета пополнения.
          </span>
        </span>
      </label>
      <p className="text-sm text-[var(--muted)]">
        Пустое поле — без ограничения. Сейчас занято мест: {usedSlots}
        {placementSlots !== "" && ` из ${placementSlots}`}. Место занимают объявления,
        размещённые администратором вручную, и объявления с неистёкшим оплаченным сроком,
        включая временно снятые с публикации, а также незавершённые счета.
      </p>
      {message && <p role="status" className="text-sm">{message}</p>}
      <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={!loaded || loading || saving}>
        {saving ? "Сохраняем…" : "Сохранить цены"}
      </button>
      <div className="space-y-2 border-t border-[var(--line)] pt-4">
        <h3 className="font-semibold">Незавершённые заказы</h3>
        <p className="text-sm text-[var(--muted)]">
          При статусе «требует проверки» сверьте заказ с GMPay перед любыми действиями. Показаны последние 100 заказов.
        </p>
        {orders.length === 0 && <p className="text-sm">Нет незавершённых заказов.</p>}
        {orders.map((order) => (
          <div key={order.id} className="rounded-xl border border-[var(--line)] p-3 text-sm">
            <p>{order.service === "placement" ? "Размещение" : "UP"} · {formatServicePrice(order.amountMinor)} {order.currency}</p>
            <p>Пользователь #{order.userId}, объявление #{order.listingId}</p>
            <p>Заказ: {order.id}</p>
            <p>{order.status === "review" ? "Требует проверки" : order.status === "creating" ? "Счёт создаётся" : order.status === "paid" ? "Оплачен, ожидает публикации" : "Ожидает оплаты"}</p>
          </div>
        ))}
      </div>
      <div className="space-y-2 border-t border-[var(--line)] pt-4">
        <h3 className="font-semibold">Незавершённые пополнения</h3>
        <p className="text-sm text-[var(--muted)]">Перед закрытием проверьте фактические поступления в GMPay: API не сообщает сумму поступивших средств. При полной или частичной оплате счёт закрывать нельзя. Автоматического возврата нет.</p>
        {topupMessage && <p role="status" className="text-sm">{topupMessage}</p>}
        {topups.length === 0 && <p className="text-sm">Нет незавершённых пополнений.</p>}
        {topups.map((topup) => (
          <div key={topup.id} className="rounded-xl border border-[var(--line)] p-3 text-sm">
            <p>{formatServicePrice(topup.amountMinor)} USD · пользователь #{topup.userId}</p>
            <p>Счёт: {topup.id}</p>
            <p>{topup.status === "review" ? "Требует проверки" : topup.status === "creating" ? "Счёт создаётся" : "Ожидает оплаты"}</p>
            {topup.status === "review" && (
              <button type="button" className="btn btn-sm btn-secondary mt-2" disabled={closingTopupId !== null} onClick={() => void closeTopup(topup.id)}>
                {closingTopupId === topup.id ? "Проверяем…" : "Проверить и закрыть"}
              </button>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

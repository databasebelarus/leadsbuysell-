"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { formatServicePrice, type PaidServiceCurrency } from "@/lib/paid-service-pricing";

type AdminOrder = {
  id: string;
  userId: number;
  userName: string | null;
  listingId: number;
  service: "placement" | "bump";
  status: "creating" | "pending" | "paid" | "review";
  amountMinor: number;
  currency: string;
};

export function PaidServiceSettingsAdmin() {
  const [section, setSection] = useState<"pricing" | "limits">("pricing");
  const [currency, setCurrency] = useState<PaidServiceCurrency>("USD");
  const [placementPrice, setPlacementPrice] = useState("");
  const [bumpPrice, setBumpPrice] = useState("");
  const [placementSlots, setPlacementSlots] = useState("");
  const [listingsPerCategoryLimit, setListingsPerCategoryLimit] = useState("");
  const [placementDurationDays, setPlacementDurationDays] = useState("");
  const [listingLifetimeDays, setListingLifetimeDays] = useState("");
  const [usedSlots, setUsedSlots] = useState(0);
  const [walletTopupsEnabled, setWalletTopupsEnabled] = useState(true);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [closingTopupId, setClosingTopupId] = useState<string | null>(null);
  const [creditTopupId, setCreditTopupId] = useState<string | null>(null);
  const [creditNetwork, setCreditNetwork] = useState("");
  const [creditHash, setCreditHash] = useState("");
  const [confirmedFullPayment, setConfirmedFullPayment] = useState(false);
  const [confirmedHistoryChecked, setConfirmedHistoryChecked] = useState(false);
  const [message, setMessage] = useState("");
  const [topupMessage, setTopupMessage] = useState("");
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [topups, setTopups] = useState<{ id: string; userId: number; userName: string | null; status: string; amountMinor: number }[]>([]);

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
          setListingsPerCategoryLimit(data.listingsPerCategoryLimit ?? "");
          setPlacementDurationDays(data.placementDurationDays);
          setListingLifetimeDays(data.listingLifetimeDays ?? "");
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
          placementDurationDays,
          walletTopupsEnabled,
          listingsPerCategoryLimit,
          listingLifetimeDays,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Не удалось сохранить цены");
      setMessage("Настройки сохранены");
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

  function openCredit(id: string) {
    setCreditTopupId(id);
    setCreditNetwork("");
    setCreditHash("");
    setConfirmedFullPayment(false);
    setConfirmedHistoryChecked(false);
    setTopupMessage("");
  }

  async function creditTopup(topup: { id: string; userId: number; amountMinor: number }) {
    if (!confirm(`Зачислить ${formatServicePrice(topup.amountMinor)} USD пользователю #${topup.userId} по счёту ${topup.id}? Это действие изменит баланс.`)) return;
    setClosingTopupId(topup.id);
    setTopupMessage("");
    try {
      const response = await fetch(`/api/admin/wallet-topups/${encodeURIComponent(topup.id)}/credit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          network: creditNetwork,
          transactionHash: creditHash,
          confirmedFullPayment,
          confirmedHistoryChecked,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Не удалось зачислить платёж");
      setTopups((current) => current.filter((item) => item.id !== topup.id));
      setCreditTopupId(null);
      setTopupMessage("Платёж зачислен на баланс пользователя");
    } catch (error) {
      setTopupMessage(error instanceof Error ? error.message : "Не удалось зачислить платёж");
    } finally {
      setClosingTopupId(null);
    }
  }

  return (
    <section className="card-surface max-w-3xl space-y-4 p-5">
      <h2 className="font-[family-name:var(--font-fraunces)] text-2xl">Цены услуг</h2>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Разделы настроек">
        {([
          ["pricing", "Стоимость и кошелёк"],
          ["limits", "Сроки и лимиты"],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={`btn ${section === key ? "btn-primary" : "btn-secondary"}`}
            aria-pressed={section === key}
            aria-controls="paid-services-content"
            onClick={() => setSection(key)}
          >
            {label}
          </button>
        ))}
      </div>

      <div id="paid-services-content" className="space-y-4">
        {section === "pricing" && (
          <>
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
              <span>Цена размещения на главной</span>
              <input type="text" inputMode="decimal" value={placementPrice} onChange={(event) => setPlacementPrice(event.target.value)} disabled={loading || saving} placeholder="Например, 10.00" className="rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] p-3" />
            </label>
            <label className="field">
              <span>Платный UP</span>
              <input type="text" inputMode="decimal" value={bumpPrice} onChange={(event) => setBumpPrice(event.target.value)} disabled={loading || saving} placeholder="Например, 1.00" className="rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] p-3" />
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
            {message && <p role="status" className="text-sm">{message}</p>}
            <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={!loaded || loading || saving}>
              {saving ? "Сохраняем…" : "Сохранить настройки"}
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
                  <p>
                    <Link href={`/admin/users/${order.userId}`} className="text-[var(--brand)] underline">
                      {order.userName ?? `Пользователь #${order.userId}`}
                    </Link>
                    , объявление #{order.listingId}
                  </p>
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
                  <p>{formatServicePrice(topup.amountMinor)} USD · <Link href={`/admin/users/${topup.userId}`} className="text-[var(--brand)] underline">{topup.userName ?? `пользователь #${topup.userId}`}</Link></p>
                  <p>Счёт: {topup.id}</p>
                  <p>{topup.status === "review" ? "Требует проверки" : topup.status === "creating" ? "Счёт создаётся" : "Ожидает оплаты"}</p>
                  {topup.status === "review" && <>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button type="button" className="btn btn-sm btn-secondary" disabled={closingTopupId !== null} onClick={() => void closeTopup(topup.id)}>
                        Проверить и закрыть
                      </button>
                      <button type="button" className="btn btn-sm btn-secondary" disabled={closingTopupId !== null} onClick={() => openCredit(topup.id)}>
                        Проверить и зачислить
                      </button>
                    </div>
                    {creditTopupId === topup.id && (
                      <div className="mt-3 space-y-3 rounded-xl border border-[var(--line)] p-3">
                        <p>Проверьте перевод в GMPay и блокчейне. Сумма одного указанного перевода должна точно совпадать с суммой к оплате в GMPay. Частичную оплату и переплату этой кнопкой не зачисляйте.</p>
                        <label className="field">
                          <span>Сеть перевода</span>
                          <select value={creditNetwork} onChange={(event) => setCreditNetwork(event.target.value)} disabled={closingTopupId !== null} className="rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] p-3">
                            <option value="">Выберите сеть</option>
                            <option value="tron">TRON</option>
                            <option value="bsc">BSC</option>
                            <option value="polygon">Polygon</option>
                            <option value="ethereum">Ethereum</option>
                            <option value="solana">Solana</option>
                          </select>
                        </label>
                        <label className="field">
                          <span>Хеш перевода</span>
                          <input type="text" value={creditHash} onChange={(event) => setCreditHash(event.target.value)} disabled={closingTopupId !== null} maxLength={128} className="rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] p-3" />
                        </label>
                        <label className="flex items-start gap-2">
                          <input type="checkbox" checked={confirmedFullPayment} onChange={(event) => setConfirmedFullPayment(event.target.checked)} disabled={closingTopupId !== null} />
                          <span>Я проверил сеть, адрес, подтверждения и то, что этот перевод точно соответствует сумме счёта и принадлежит пользователю.</span>
                        </label>
                        <label className="flex items-start gap-2">
                          <input type="checkbox" checked={confirmedHistoryChecked} onChange={(event) => setConfirmedHistoryChecked(event.target.checked)} disabled={closingTopupId !== null} />
                          <span>Я проверил историю в GMPay и на сайте: этот перевод ранее не был зачислен по другому счёту. Автоматические зачисления сайт по хешу не проверяет.</span>
                        </label>
                        <div className="flex flex-wrap gap-2">
                          <button type="button" className="btn btn-sm btn-primary" disabled={closingTopupId !== null || !creditNetwork || !creditHash.trim() || !confirmedFullPayment || !confirmedHistoryChecked} onClick={() => void creditTopup(topup)}>
                            {closingTopupId === topup.id ? "Зачисляем…" : `Зачислить ${formatServicePrice(topup.amountMinor)} USD`}
                          </button>
                          <button type="button" className="btn btn-sm btn-secondary" disabled={closingTopupId !== null} onClick={() => setCreditTopupId(null)}>Отмена</button>
                        </div>
                      </div>
                    )}
                  </>}
                </div>
              ))}
            </div>
          </>
        )}

        {section === "limits" && (
          <>
            <p className="text-sm text-[var(--muted)]">
              Сроки и лимиты применяются к новым действиям и к следующей
              автоматической проверке. Уже выданные сроки не пересчитываются.
            </p>
            <label className="field">
              <span>Срок рекламного размещения, дней</span>
              <input type="number" min="1" max="365" step="1" value={placementDurationDays} onChange={(event) => setPlacementDurationDays(event.target.value)} disabled={loading || saving} className="rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] p-3" />
            </label>
            <p className="text-sm text-[var(--muted)]">От 1 до 365 дней. Новый срок применяется только к новым покупкам.</p>
            <label className="field">
              <span>Срок жизни объявления, дней</span>
              <input type="number" min="1" max="365" step="1" value={listingLifetimeDays} onChange={(event) => setListingLifetimeDays(event.target.value)} disabled={loading || saving} className="rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] p-3" />
            </label>
            <p className="text-sm text-[var(--muted)]">
              От 1 до 365 дней. Объявление удаляется, если за это время владелец его
              не редактировал и не поднимал. Таймер обнуляют обычный UP, платный UP,
              редактирование и рекламное размещение. Новое значение применяется
              к следующей проверке.
            </p>
            <label className="field">
              <span>Мест в рекламном блоке</span>
              <input type="text" inputMode="numeric" value={placementSlots} onChange={(event) => setPlacementSlots(event.target.value)} disabled={loading || saving} placeholder="Например, 6" className="rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] p-3" />
            </label>
            <p className="text-sm text-[var(--muted)]">
              Пустое поле — без ограничения. Сейчас занято мест: {usedSlots}
              {placementSlots !== "" && ` из ${placementSlots}`}. Место занимают объявления,
              размещённые администратором вручную, и объявления с неистёкшим оплаченным сроком,
              включая размещения на модерации и приостановленные по прежним правилам,
              а также незавершённые счета.
            </p>
            <label className="field">
              <span>Объявлений в одной категории от одного пользователя</span>
              <input type="text" inputMode="numeric" value={listingsPerCategoryLimit} onChange={(event) => setListingsPerCategoryLimit(event.target.value)} disabled={loading || saving} placeholder="Например, 3" className="rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] p-3" />
            </label>
            <p className="text-sm text-[var(--muted)]">
              Пустое поле — без ограничения. Лимит считает все объявления пользователя
              в категории, кроме удалённых: на модерации, одобренные и отклонённые.
              Удалённые объявления лимит не занимают.
            </p>
            {message && <p role="status" className="text-sm">{message}</p>}
            <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={!loaded || loading || saving}>
              {saving ? "Сохраняем…" : "Сохранить настройки"}
            </button>
          </>
        )}
      </div>
    </section>
  );
}

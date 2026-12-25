"use client";

import { useState } from "react";
import { formatServicePrice, type PaidServiceCurrency } from "@/lib/paid-service-pricing";
import { purchasePaidService } from "@/lib/paid-service-client";
import { formatPlacementDuration, formatPlacementRemaining } from "@/lib/paid-placement";

export type PaidServiceOffer = {
  enabled: boolean;
  currency: PaidServiceCurrency;
  placementPriceMinor: number | null;
  bumpPriceMinor: number | null;
  placementSlotsLeft: number | null;
  placementDurationDays: number;
  orders: {
    id: string;
    listingId: number;
    service: "placement" | "bump";
    status: "creating" | "pending" | "paid" | "review";
    paymentUrl: string | null;
    currency: PaidServiceCurrency;
    amountMinor: number;
  }[];
};

export function PaidServiceControl({
  listingId,
  active,
  placementActive,
  placementUntil,
  placementPausedAt,
  isAdminPlacement,
  now,
  offer,
  onChanged,
  onOpenWallet,
}: {
  listingId: number;
  active: boolean;
  placementActive: boolean;
  placementUntil: string | null;
  placementPausedAt: string | null;
  isAdminPlacement: boolean;
  now: number | null;
  offer: PaidServiceOffer;
  onChanged: () => void;
  onOpenWallet: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function purchase(service: "placement" | "bump", amountMinor: number) {
    const duration = service === "placement" ? ` за ${formatPlacementDuration(offer.placementDurationDays)}` : "";
    if (!confirm(`Списать ${formatServicePrice(amountMinor)} USD с кошелька${duration}?`)) return;
    setBusy(true);
    setError("");
    try {
      await purchasePaidService(listingId, service, amountMinor, service === "placement" ? offer.placementDurationDays : undefined);
      onChanged();
    } catch (purchaseError) {
      setError(purchaseError instanceof Error ? purchaseError.message : "Не удалось оплатить услугу");
      onChanged();
    } finally {
      setBusy(false);
    }
  }

  async function retryOrder(id: string) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/paid-services/retry", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Не удалось проверить счёт");
      onChanged();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Не удалось проверить счёт");
    } finally {
      setBusy(false);
    }
  }

  if (!offer.enabled && !placementActive) return null;
  const orders = offer.orders.filter((order) => order.listingId === listingId);
  const remaining = placementUntil && now !== null
    ? formatPlacementRemaining(placementUntil, placementPausedAt, now)
    : null;
  return (
    <div className="space-y-2 border-t border-[var(--line)] pt-3">
      {offer.enabled && <p className="text-xs text-[var(--muted)]">Оплата с кошелька в USD. <button type="button" className="underline" onClick={onOpenWallet}>Пополнить кошелёк</button></p>}
      {offer.enabled && offer.currency !== "USD" && <p className="text-sm">Платные услуги временно недоступны: цены должны быть установлены в USD.</p>}
      {placementActive && (isAdminPlacement ? (
        <span className="chip badge-approved">
          Размещено администратором безвозмездно
        </span>
      ) : (
        <button type="button" className="btn btn-secondary" disabled>
          {remaining
            ? `Размещение: ${remaining}${placementPausedAt ? " (пауза)" : ""}`
            : now === null ? "Загружаем срок размещения…" : "Срок размещения недоступен"}
        </button>
      ))}
      {offer.enabled && !placementActive && offer.placementSlotsLeft === 0 && (
        <p className="text-sm">Свободных мест в рекламном блоке нет. Попробуйте позже.</p>
      )}
      {orders.map((order) => (
        <div key={order.id} className="space-y-1 text-sm">
          {order.service === "placement" ? "Рекламный блок" : "Платный UP"}:{" "}
          {order.status === "review" ? "платёж требует проверки администратором" :
            order.status === "paid" ? "оплачен, ожидает публикации" :
            order.paymentUrl ? <a href={order.paymentUrl} target="_blank" rel="noopener noreferrer" className="underline">открыть счёт</a> : "счёт подготавливается"}
          {order.status === "creating" && (
            <button type="button" className="btn btn-sm btn-secondary ml-2" disabled={busy}
              onClick={() => void retryOrder(order.id)}>
              Повторить запрос счёта
            </button>
          )}
        </div>
      ))}
      {offer.enabled && active && offer.currency === "USD" && <div className="flex flex-wrap gap-2">
        {offer.placementPriceMinor !== null && !placementActive && offer.placementSlotsLeft !== 0 && !orders.some((order) => order.service === "placement") && (
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => void purchase("placement", offer.placementPriceMinor!)}>
            {busy ? "Оплачиваем…" : `Разместить в рекламном блоке на ${formatPlacementDuration(offer.placementDurationDays)} — ${formatServicePrice(offer.placementPriceMinor)} USD`}
          </button>
        )}
      </div>}
      {error && <p role="alert" className="text-sm text-[var(--danger)]">{error}</p>}
    </div>
  );
}

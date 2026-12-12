"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { SITE_TIME_ZONE } from "@/lib/format";
import { LISTING_BUMP_COOLDOWN_MS } from "@/lib/listing-bump-constants";
import { purchasePaidService } from "@/lib/paid-service-client";
import { formatServicePrice } from "@/lib/paid-service-pricing";

export function ListingBumpControl({
  listingId,
  bumpedAt,
  isAdmin = false,
  paidBumpPriceMinor = null,
  onBumped,
}: {
  listingId: number;
  bumpedAt: string | null;
  isAdmin?: boolean;
  paidBumpPriceMinor?: number | null;
  onBumped?: () => void;
}) {
  const router = useRouter();
  const [now, setNow] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState("");
  const [serverAvailableAt, setServerAvailableAt] = useState<number | null>(
    null,
  );
  const storedAvailableAt = bumpedAt
    ? new Date(bumpedAt).getTime() + LISTING_BUMP_COOLDOWN_MS
    : null;
  const availableAt = serverAvailableAt ?? storedAvailableAt;
  const coolingDown =
    availableAt !== null && (now === null || availableAt > now);

  useEffect(() => {
    const updateTime = () => setNow(Date.now());
    void Promise.resolve().then(updateTime);
    const interval = setInterval(updateTime, 60_000);
    return () => clearInterval(interval);
  }, []);

  async function bump() {
    setError("");
    setBusy(true);
    try {
      const path = isAdmin
        ? `/api/admin/listings/${listingId}/bump`
        : `/api/listings/${listingId}/bump`;
      const response = await fetch(path, { method: "POST" });
      const data = await response.json();
      if (!response.ok) {
        if (data.availableAt) {
          setServerAvailableAt(new Date(data.availableAt).getTime());
        }
        setError(data.error || "Не удалось поднять объявление");
        return;
      }
      setServerAvailableAt(
        new Date(data.bumpedAt).getTime() + LISTING_BUMP_COOLDOWN_MS,
      );
      if (onBumped) onBumped();
      else router.refresh();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Не удалось поднять объявление",
      );
    } finally {
      setBusy(false);
    }
  }

  async function paidBump() {
    if (paidBumpPriceMinor === null) return;
    if (!confirm(`Списать ${formatServicePrice(paidBumpPriceMinor)} USD с кошелька?`)) return;
    setError("");
    setPaying(true);
    try {
      await purchasePaidService(listingId, "bump", paidBumpPriceMinor);
      setServerAvailableAt(Date.now() + LISTING_BUMP_COOLDOWN_MS);
      if (onBumped) onBumped();
      else router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось оплатить услугу");
      if (onBumped) onBumped();
    } finally {
      setPaying(false);
    }
  }

  const nextBumpLabel =
    availableAt === null
      ? ""
      : now === null
        ? "через 24 ч"
        : new Intl.DateTimeFormat("ru-RU", {
            timeZone: SITE_TIME_ZONE,
            day: "2-digit",
            month: "short",
            hour: "2-digit",
            minute: "2-digit",
          }).format(availableAt);

  return (
    <div className="space-y-1">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => void bump()}
          disabled={busy || paying || coolingDown}
          title={
            coolingDown
              ? `Следующее поднятие: ${nextBumpLabel}${now === null ? "" : " (по Минску)"}`
              : "Поднять объявление в каталоге"
          }
        >
          {busy
            ? "Поднимаем…"
            : coolingDown
              ? `UP доступен ${nextBumpLabel}`
              : "UP"}
        </button>
        {coolingDown && paidBumpPriceMinor !== null && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void paidBump()}
            disabled={busy || paying}
            title="Поднять объявление сейчас, не дожидаясь бесплатного UP"
          >
            {paying
              ? "Оплачиваем…"
              : `Платный UP — ${formatServicePrice(paidBumpPriceMinor)} USD`}
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-xs text-[var(--danger)]">
          {error}
        </p>
      )}
    </div>
  );
}

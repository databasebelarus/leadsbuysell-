"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { SITE_TIME_ZONE } from "@/lib/format";
import { LISTING_BUMP_COOLDOWN_MS } from "@/lib/listing-bump-constants";

export function ListingBumpControl({
  listingId,
  bumpedAt,
  isAdmin = false,
  onBumped,
}: {
  listingId: number;
  bumpedAt: string | null;
  isAdmin?: boolean;
  onBumped?: () => void;
}) {
  const router = useRouter();
  const [now, setNow] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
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
      <button
        type="button"
        className="btn btn-secondary"
        onClick={() => void bump()}
        disabled={busy || coolingDown}
        title={
          coolingDown
            ? `Следующее поднятие: ${nextBumpLabel}${now === null ? "" : " (по Минску)"}`
            : "Поднять объявление в каталоге"
        }
      >
        {busy
          ? "Поднимаем…"
          : coolingDown
            ? `UP доступен ${nextBumpLabel}${now === null ? "" : " (по Минску)"}`
            : "UP"}
      </button>
      {error && (
        <p role="alert" className="text-xs text-[var(--danger)]">
          {error}
        </p>
      )}
    </div>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function AdminListingPaidPlacementControl({
  listingId,
  isPaidPlacement,
}: {
  listingId: number;
  isPaidPlacement: boolean;
}) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [durationDays, setDurationDays] = useState("");

  async function togglePlacement() {
    setError("");
    setSaving(true);
    try {
      const response = await fetch(
        `/api/admin/listings/${listingId}/paid-placement`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            isPaidPlacement: !isPaidPlacement,
            durationDays: durationDays ? Number(durationDays) : null,
          }),
        },
      );
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "Не удалось изменить рекламное размещение");
        return;
      }
      router.refresh();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Не удалось изменить рекламное размещение",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-2">
        {!isPaidPlacement && (
          <label className="flex items-center gap-1.5 text-xs text-[var(--muted)]">
            Срок, дней
            <input
              type="number"
              min={1}
              max={365}
              inputMode="numeric"
              className="min-h-9 w-20 rounded-lg border border-[var(--line)] px-2 text-sm"
              value={durationDays}
              onChange={(e) => setDurationDays(e.target.value)}
              placeholder="бессрочно"
              aria-label="Срок размещения в рекламном блоке, дней"
            />
          </label>
        )}
        <button
          type="button"
          className={`btn btn-sm ${isPaidPlacement ? "btn-secondary" : "btn-primary"}`}
          onClick={() => void togglePlacement()}
          disabled={saving}
        >
          {saving
            ? "Сохраняем…"
            : isPaidPlacement
              ? "Снять из рекламного блока"
              : "В рекламный блок"}
        </button>
      </div>
      {error && (
        <p role="alert" className="text-xs text-[var(--danger)]">
          {error}
        </p>
      )}
    </div>
  );
}

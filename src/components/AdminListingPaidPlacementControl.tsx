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

  async function togglePlacement() {
    setError("");
    setSaving(true);
    try {
      const response = await fetch(
        `/api/admin/listings/${listingId}/paid-placement`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isPaidPlacement: !isPaidPlacement }),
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
            : "Разместить в рекламном блоке"}
      </button>
      {error && (
        <p role="alert" className="text-xs text-[var(--danger)]">
          {error}
        </p>
      )}
    </div>
  );
}

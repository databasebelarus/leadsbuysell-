"use client";

import { useState } from "react";

export function ListingPauseControl({
  listingId,
  isPaused,
  onChanged,
}: {
  listingId: number;
  isPaused: boolean;
  onChanged: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function togglePause() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/listings/${listingId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isPaused: !isPaused }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "Не удалось изменить публикацию");
        return;
      }
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось изменить публикацию");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      {error && (
        <p role="alert" className="text-sm text-[var(--danger)]">
          {error}
        </p>
      )}
      <button
        type="button"
        className="btn btn-sm btn-secondary"
        onClick={() => void togglePause()}
        disabled={busy}
      >
        {busy
          ? "Сохраняем…"
          : isPaused
            ? "Возобновить публикацию"
            : "Временно снять с публикации"}
      </button>
    </div>
  );
}

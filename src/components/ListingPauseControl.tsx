"use client";

import { useState } from "react";
import { isPlacementConfirmation, type PlacementConfirmation } from "@/lib/paid-placement";

const placementWarning =
  "При снятии объявления рекламное размещение прекратится и не восстановится при возобновлении публикации. Если осталось оплаченное время, оно будет потеряно. Для нового показа потребуется повторное размещение. Продолжить?";

export function ListingPauseControl({
  listingId,
  isPaused,
  placementActive,
  placement,
  onChanged,
}: {
  listingId: number;
  isPaused: boolean;
  placementActive: boolean;
  placement: PlacementConfirmation;
  onChanged: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function togglePause() {
    let confirmation: PlacementConfirmation | undefined;
    if (!isPaused && placementActive) {
      if (!confirm(placementWarning)) return;
      confirmation = placement;
    }
    setBusy(true);
    setError("");
    try {
      const send = async (confirmed?: PlacementConfirmation) => {
        const response = await fetch(`/api/listings/${listingId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isPaused: !isPaused, cancelPlacementConfirmation: confirmed }),
        });
        return { response, data: await response.json() };
      };
      let { response, data } = await send(confirmation);
      if (response.status === 409 && data.code === "PLACEMENT_CONFIRMATION_REQUIRED") {
        if (!isPlacementConfirmation(data.placement)) {
          throw new Error("Не удалось проверить рекламное размещение. Обновите страницу.");
        }
        if (!confirm(placementWarning)) {
          onChanged();
          return;
        }
        ({ response, data } = await send(data.placement));
      }
      if (!response.ok) {
        setError(data.error || "Не удалось изменить публикацию");
        if (data.code === "PLACEMENT_CONFIRMATION_REQUIRED") onChanged();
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

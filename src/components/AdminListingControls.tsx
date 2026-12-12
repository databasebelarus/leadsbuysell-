"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Listing } from "@/lib/types";

type Action = "unpublish" | "delete";

export function AdminListingControls({
  listingId,
  status,
  isPaused,
  onChanged,
  compact = false,
  deleteLabel = "Удалить объявление",
}: {
  listingId: number;
  status: Listing["status"];
  isPaused: boolean;
  onChanged?: () => void;
  compact?: boolean;
  deleteLabel?: string;
}) {
  const router = useRouter();
  const [busyAction, setBusyAction] = useState<Action | null>(null);
  const [error, setError] = useState("");

  async function performAction(
    action: Action,
    request: () => Promise<Response>,
    fallbackError: string,
  ) {
    setError("");
    setBusyAction(action);
    try {
      const response = await request();
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || fallbackError);
        return;
      }
      if (onChanged) onChanged();
      else router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : fallbackError);
    } finally {
      setBusyAction(null);
    }
  }

  function unpublish() {
    const rejectionReason = prompt("Причина снятия с публикации")?.trim();
    if (!rejectionReason) return;

    void performAction(
      "unpublish",
      () =>
        fetch(`/api/admin/listings/${listingId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: "rejected", rejectionReason }),
        }),
      "Не удалось снять объявление с публикации",
    );
  }

  function deleteListing() {
    if (!confirm("Удалить объявление? Оставшийся оплаченный срок размещения будет потерян.")) return;

    void performAction(
      "delete",
      () => fetch(`/api/admin/listings/${listingId}`, { method: "DELETE" }),
      "Не удалось удалить объявление",
    );
  }

  return (
    <div
      className={
        compact
          ? "space-y-2"
          : "space-y-2 border-t border-[var(--line)] px-2 py-3"
      }
    >
      {error && (
        <p role="alert" className="text-sm text-[var(--danger)]">
          {error}
        </p>
      )}
      <div className="flex flex-nowrap gap-1">
        {status === "approved" && !isPaused && (
          <button
            type="button"
            className="btn btn-sm btn-secondary whitespace-nowrap px-2 text-xs"
            onClick={unpublish}
            disabled={busyAction !== null}
          >
            {busyAction === "unpublish" ? "Снимаем…" : "Снять с публикации"}
          </button>
        )}
        <button
          type="button"
          className="btn btn-sm btn-danger whitespace-nowrap px-2 text-xs"
          onClick={deleteListing}
          disabled={busyAction !== null}
        >
          {busyAction === "delete" ? "Удаляем…" : deleteLabel}
        </button>
      </div>
    </div>
  );
}

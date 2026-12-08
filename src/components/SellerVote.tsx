"use client";

import { useState } from "react";
import { ThumbIcon } from "@/components/ThumbIcon";

export function SellerVote({
  listingId,
  initialVote,
}: {
  listingId: number;
  initialVote: boolean | null;
}) {
  const [vote, setVote] = useState(initialVote);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submitVote(positive: boolean) {
    setError("");
    setBusy(true);
    try {
      const response = await fetch(`/api/listings/${listingId}/seller-vote`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ positive }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "Не удалось сохранить оценку");
        return;
      }
      setVote(positive);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось сохранить оценку");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="flex flex-col items-end gap-2" aria-label="Оценка автора объявления">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <p className="text-sm text-[var(--muted)]">Оценить автора</p>
        <button
          type="button"
          className={`btn h-11 w-11 !p-0 ${vote === true ? "btn-primary" : "btn-secondary"}`}
          aria-label="Положительная оценка автору"
          aria-pressed={vote === true}
          title="Положительная оценка"
          disabled={busy}
          onClick={() => void submitVote(true)}
        >
          <ThumbIcon />
        </button>
        <button
          type="button"
          className={`btn h-11 w-11 !p-0 ${vote === false ? "btn-primary" : "btn-secondary"}`}
          aria-label="Отрицательная оценка автору"
          aria-pressed={vote === false}
          title="Отрицательная оценка"
          disabled={busy}
          onClick={() => void submitVote(false)}
        >
          <ThumbIcon down />
        </button>
      </div>
      {error && <p role="alert" className="text-sm text-[var(--danger)]">{error}</p>}
    </section>
  );
}

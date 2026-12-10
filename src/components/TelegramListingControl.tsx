"use client";

import { useState } from "react";

type Confirmation = {
  status: "sent" | "uncertain";
  updatedAt: number;
};

function isConfirmation(value: unknown): value is Confirmation {
  return typeof value === "object" && value !== null &&
    "status" in value && (value.status === "sent" || value.status === "uncertain") &&
    "updatedAt" in value && typeof value.updatedAt === "number" && Number.isSafeInteger(value.updatedAt);
}

export function TelegramListingControl({ listingId }: { listingId: number }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function send(confirmation?: Confirmation) {
    const response = await fetch(`/api/admin/listings/${listingId}/telegram`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(confirmation ? { confirmation } : {}),
    });
    const data: unknown = await response.json();
    if (typeof data !== "object" || data === null) {
      throw new Error("Сервер вернул некорректный ответ");
    }
    if (response.status === 409 && "code" in data && data.code === "confirmation_required" &&
        "confirmation" in data && isConfirmation(data.confirmation)) {
      return { confirmation: data.confirmation };
    }
    if (!response.ok) {
      throw new Error("error" in data && typeof data.error === "string" ? data.error : "Не удалось поставить объявление в очередь");
    }
    if (!("queued" in data) || data.queued !== true) {
      throw new Error("Сервер вернул некорректный ответ");
    }
    return { confirmation: null };
  }

  async function queueListing() {
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const result = await send();
      if (result.confirmation) {
        const message = result.confirmation.status === "sent"
          ? "Это объявление уже отправлялось. Опубликовать его ещё раз?"
          : "Результат предыдущей отправки неизвестен. Сообщение могло появиться в канале. Отправить ещё раз?";
        if (!window.confirm(message)) return;
        const retry = await send(result.confirmation);
        if (retry.confirmation) throw new Error("Состояние отправки изменилось. Нажмите кнопку ещё раз.");
      }
      setNotice("Объявление добавлено в очередь Telegram");
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : "Не удалось поставить объявление в очередь");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-1">
      <button type="button" className="btn btn-telegram" onClick={() => void queueListing()} disabled={busy}>
        {busy ? "Добавляем…" : "Отправить в Telegram"}
      </button>
      {error && <p role="alert" className="text-xs text-[var(--danger)]">{error}</p>}
      {notice && <p role="status" className="text-xs text-[var(--muted)]">{notice}</p>}
    </div>
  );
}

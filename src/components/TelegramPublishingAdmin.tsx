"use client";

import { useEffect, useState } from "react";

type SettingsResponse = {
  enabled?: unknown;
  configured?: unknown;
  error?: unknown;
};

export function TelegramPublishingAdmin() {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [configured, setConfigured] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function loadSettings() {
      try {
        const response = await fetch("/api/admin/telegram", { cache: "no-store" });
        const data: SettingsResponse = await response.json();
        if (!response.ok) {
          throw new Error(typeof data.error === "string" ? data.error : "Не удалось загрузить настройку Telegram");
        }
        if (typeof data.enabled !== "boolean" || typeof data.configured !== "boolean") {
          throw new Error("Сервер вернул некорректную настройку Telegram");
        }
        if (active) {
          setEnabled(data.enabled);
          setConfigured(data.configured);
        }
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : "Не удалось загрузить настройку Telegram");
      }
    }
    void loadSettings();
    return () => { active = false; };
  }, []);

  async function saveSettings(nextEnabled: boolean) {
    setError("");
    setSaving(true);
    try {
      const response = await fetch("/api/admin/telegram", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: nextEnabled }),
      });
      const data: SettingsResponse = await response.json();
      if (!response.ok) {
        throw new Error(typeof data.error === "string" ? data.error : "Не удалось сохранить настройку Telegram");
      }
      if (typeof data.enabled !== "boolean") {
        throw new Error("Сервер вернул некорректную настройку Telegram");
      }
      setEnabled(data.enabled);
    } catch (saveError) {
      const message = saveError instanceof Error ? saveError.message : "Не удалось сохранить настройку Telegram";
      setError(`${message}. Обновите страницу, чтобы проверить состояние.`);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="card-surface max-w-3xl space-y-4 p-5">
      <div>
        <h2 className="font-[family-name:var(--font-fraunces)] text-2xl">Публикация в Telegram</h2>
        <p className="mt-1 text-sm text-[var(--muted)]">
          После включения будут отправлены активные объявления, которые ещё не публиковались.
          Запрос, начатый до выключения, может успеть завершиться.
        </p>
      </div>
      <label className="flex items-center gap-3">
        <input
          type="checkbox"
          role="switch"
          checked={enabled === true}
          disabled={enabled === null || saving}
          onChange={(event) => void saveSettings(event.target.checked)}
        />
        <span>Отправка объявлений {enabled === null ? "загружается…" : enabled ? "включена" : "выключена"}</span>
      </label>
      {enabled !== null && !configured && (
        <p className="text-sm text-[var(--muted)]">
          Бот или канал не настроен на сервере. Объявления не отправляются.
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-xl bg-[var(--danger-soft)] px-3 py-2 text-sm text-[var(--danger)]">
          {error}
        </p>
      )}
    </section>
  );
}

"use client";

import { useEffect, useState } from "react";

type SettingsResponse = {
  enabled?: unknown;
  configured?: unknown;
  error?: unknown;
};

type BotState =
  | { status: "loading" | "unconfigured" | "error" }
  | { status: "ready"; name: string; username: string | null };

type TelegramSwitchProps = {
  endpoint: string;
  title: string;
  description: string;
  label: string;
  notConfigured: string;
  bot: BotState;
};

function TelegramSwitch({ endpoint, title, description, label, notConfigured, bot }: TelegramSwitchProps) {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [configured, setConfigured] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function loadSettings() {
      try {
        const response = await fetch(endpoint, { cache: "no-store" });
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
  }, [endpoint]);

  async function saveSettings(nextEnabled: boolean) {
    setError("");
    setSaving(true);
    try {
      const response = await fetch(endpoint, {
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
        <h2 className="font-[family-name:var(--font-fraunces)] text-2xl">{title}</h2>
        <p className="mt-1 text-sm text-[var(--muted)]">
          {description}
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
        <span>{label} {enabled === null ? "загружается…" : enabled ? "включена" : "выключена"}</span>
      </label>
      <p className="text-sm">
        Бот:{" "}
        {bot.status === "ready" ? (
          <span>
            {bot.name}{bot.username ? ` (@${bot.username})` : ""}{" "}
            <span className="text-green-700 dark:text-green-400" aria-label="Токен подтверждён Telegram" title="Токен подтверждён Telegram">✓</span>
          </span>
        ) : bot.status === "loading" ? "загружается…" :
          bot.status === "unconfigured" ? "не настроен" : "не удалось определить"}
      </p>
      {enabled !== null && !configured && (
        <p className="text-sm text-[var(--muted)]">
          {notConfigured}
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

export function TelegramPublishingAdmin() {
  const [bot, setBot] = useState<BotState>({ status: "loading" });

  useEffect(() => {
    let active = true;
    async function loadBot() {
      try {
        const response = await fetch("/api/admin/telegram/bot", { cache: "no-store" });
        const data: unknown = await response.json();
        if (!response.ok || !data || typeof data !== "object" || !("bot" in data)) throw new Error("Invalid bot response");
        if (data.bot === null) {
          if (active) setBot({ status: "unconfigured" });
        } else if (typeof data.bot === "object" && "name" in data.bot && typeof data.bot.name === "string" &&
          "username" in data.bot && (data.bot.username === null || typeof data.bot.username === "string")) {
          if (active) setBot({ status: "ready", name: data.bot.name, username: data.bot.username });
        } else {
          throw new Error("Invalid bot response");
        }
      } catch {
        if (active) setBot({ status: "error" });
      }
    }
    void loadBot();
    return () => { active = false; };
  }, []);

  return (
    <div className="space-y-4">
      <TelegramSwitch
        endpoint="/api/admin/telegram"
        title="Публикация в Telegram"
        description="После включения будут отправлены активные объявления, которые ещё не публиковались. Запрос, начатый до выключения, может успеть завершиться."
        label="Отправка объявлений"
        notConfigured="Бот или канал не настроен на сервере. Объявления не отправляются."
        bot={bot}
      />
      <TelegramSwitch
        endpoint="/api/admin/telegram/moderation"
        title="Личные уведомления о модерации"
        description="При выключении ожидающие уведомления отменяются. Объявления, поступившие за время отключения, после включения не отправляются. Уже обрабатываемое уведомление может успеть прийти."
        label="Отправка уведомлений"
        notConfigured="Бот или личный чат не настроен на сервере. Уведомления не отправляются."
        bot={bot}
      />
    </div>
  );
}

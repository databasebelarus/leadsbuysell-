"use client";

import { useEffect, useState } from "react";

type AnnouncementResponse = {
  content?: unknown;
  error?: unknown;
};

function getErrorMessage(data: AnnouncementResponse, fallback: string) {
  return typeof data.error === "string" ? data.error : fallback;
}

export function SiteAnnouncementAdmin() {
  const [content, setContent] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadAnnouncement() {
      try {
        const response = await fetch("/api/admin/announcement", {
          cache: "no-store",
        });
        const data: AnnouncementResponse = await response.json();
        if (!response.ok) {
          throw new Error(
            getErrorMessage(data, "Не удалось загрузить уведомление"),
          );
        }
        if (typeof data.content !== "string") {
          throw new Error("Сервер вернул некорректный текст уведомления");
        }
        if (active) setContent(data.content);
      } catch (loadError) {
        if (active) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Не удалось загрузить уведомление",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadAnnouncement();
    return () => {
      active = false;
    };
  }, []);

  async function saveAnnouncement(nextContent: string) {
    setError("");
    setNotice("");
    setSaving(true);
    try {
      const response = await fetch("/api/admin/announcement", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: nextContent }),
      });
      const data: AnnouncementResponse = await response.json();
      if (!response.ok) {
        throw new Error(
          getErrorMessage(data, "Не удалось сохранить уведомление"),
        );
      }
      if (typeof data.content !== "string") {
        throw new Error("Сервер вернул некорректный текст уведомления");
      }
      setContent(data.content);
      setNotice(
        data.content ? "Уведомление сохранено" : "Уведомление скрыто",
      );
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Не удалось сохранить уведомление",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="card-surface max-w-3xl space-y-4 p-5">
      <div>
        <h2 className="font-[family-name:var(--font-fraunces)] text-2xl">
          Уведомление на главной
        </h2>
        <p className="mt-1 text-sm text-[var(--muted)]">
          Текст будет виден всем посетителям справа от заголовка главной
          страницы. Пустое поле скроет уведомление.
        </p>
      </div>

      <label className="field">
        <span>Текст уведомления (до 500 символов)</span>
        <textarea
          value={content}
          onChange={(event) => {
            setContent(event.target.value);
            setError("");
            setNotice("");
          }}
          rows={4}
          maxLength={500}
          disabled={loading || saving}
          placeholder="Например: Изменился график работы поддержки"
          className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] p-3"
        />
        <span className="text-xs text-[var(--muted)]">
          {content.length}/500
        </span>
      </label>

      {error && (
        <p className="rounded-xl bg-[var(--danger-soft)] px-3 py-2 text-sm text-[var(--danger)]">
          {error}
        </p>
      )}
      {notice && (
        <p className="rounded-xl bg-[var(--brand-soft)] px-3 py-2 text-sm text-[var(--brand-dark)]">
          {notice}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => void saveAnnouncement(content)}
          disabled={loading || saving}
        >
          {saving ? "Сохраняем…" : "Сохранить уведомление"}
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => void saveAnnouncement("")}
          disabled={loading || saving}
        >
          Скрыть уведомление
        </button>
      </div>
    </section>
  );
}

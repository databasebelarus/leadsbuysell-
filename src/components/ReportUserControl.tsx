"use client";

import { useState, type FormEvent } from "react";

type ReportUserControlProps = {
  userId: number;
  userName: string;
  canReport: boolean;
};

export function ReportUserControl({
  userId,
  userName,
  canReport,
}: ReportUserControlProps) {
  const [open, setOpen] = useState(false);
  const [subject, setSubject] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");
    if (subject.trim().length < 3) {
      setError("Тема должна содержать минимум 3 символа");
      return;
    }
    if (text.trim().length < 20) {
      setError("Текст жалобы должен содержать минимум 20 символов");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch(`/api/users/${userId}/reports`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subject: subject.trim(), text: text.trim() }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Не удалось отправить жалобу");
      }
      setSuccess("Жалоба отправлена");
      setSubject("");
      setText("");
      setOpen(false);
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Не удалось отправить жалобу",
      );
    } finally {
      setBusy(false);
    }
  }

  if (!canReport) return null;

  return (
    <div className="space-y-2">
      <button
        type="button"
        className="btn btn-sm btn-danger"
        onClick={() => {
          setError("");
          setSuccess("");
          setOpen(true);
        }}
      >
        Пожаловаться
      </button>
      {success && (
        <p role="status" className="text-sm text-[var(--ok)]">
          {success}
        </p>
      )}
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !busy) setOpen(false);
          }}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="report-user-title"
            onSubmit={submit}
            className="card-surface w-full max-w-lg space-y-4 p-5"
          >
            <h2 id="report-user-title" className="text-xl font-semibold">
              Жалоба на пользователя
            </h2>
            <p className="text-sm text-[var(--muted)]">
              Пользователь: {userName}
            </p>
            <label className="field">
              <span>Тема</span>
              <input
                type="text"
                value={subject}
                onChange={(event) => setSubject(event.target.value)}
                disabled={busy}
                maxLength={100}
                placeholder="Кратко опишите проблему"
                className="min-h-11 rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] px-3"
              />
            </label>
            <label className="field">
              <span>Текст жалобы</span>
              <textarea
                value={text}
                onChange={(event) => setText(event.target.value)}
                disabled={busy}
                maxLength={5000}
                rows={6}
                placeholder="Опишите жалобу подробно, минимум 20 символов"
                className="rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] px-3 py-2"
              />
              <span className="text-xs text-[var(--muted)]">
                {text.trim().length} / 5000 символов
              </span>
            </label>
            {error && (
              <p role="alert" className="text-sm text-[var(--danger)]">
                {error}
              </p>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                className="btn btn-secondary"
                disabled={busy}
                onClick={() => setOpen(false)}
              >
                Отмена
              </button>
              <button type="submit" className="btn btn-danger" disabled={busy}>
                {busy ? "Отправляем…" : "Отправить жалобу"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

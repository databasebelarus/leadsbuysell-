"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { formatDateTime } from "@/lib/format";

type ReportStatus = "open" | "resolved" | "rejected";

type UserReport = {
  id: string;
  subject: string;
  text: string;
  status: ReportStatus;
  createdAt: string;
  resolvedAt: string | null;
  reporter: { id: number; name: string; email: string };
  reported: { id: number; name: string; email: string };
  resolvedBy: { id: number; name: string } | null;
};

export function UserReportsAdmin() {
  const [status, setStatus] = useState<"all" | ReportStatus>("open");
  const [reports, setReports] = useState<UserReport[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(
        `/api/admin/reports?status=${status}&limit=200`,
        { cache: "no-store" },
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Не удалось загрузить жалобы");
      setReports(data.reports ?? []);
      setTotal(data.total ?? 0);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Не удалось загрузить жалобы");
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  async function resolve(reportId: string, nextStatus: "resolved" | "rejected") {
    setBusyId(reportId);
    setError("");
    try {
      const response = await fetch("/api/admin/reports", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: reportId, status: nextStatus }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Не удалось обработать жалобу");
      await load();
    } catch (resolveError) {
      setError(
        resolveError instanceof Error
          ? resolveError.message
          : "Не удалось обработать жалобу",
      );
    } finally {
      setBusyId(null);
    }
  }

  const statusLabel: Record<ReportStatus, string> = {
    open: "Ожидает",
    resolved: "Решена",
    rejected: "Отклонена",
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {(["all", "open", "resolved", "rejected"] as const).map((filter) => (
          <button
            key={filter}
            type="button"
            className={`btn btn-sm ${status === filter ? "btn-primary" : "btn-secondary"}`}
            onClick={() => setStatus(filter)}
          >
            {filter === "all"
              ? "Все"
              : filter === "open"
                ? "Ожидают"
                : filter === "resolved"
                  ? "Решённые"
                  : "Отклонённые"}
          </button>
        ))}
        <span className="ml-auto text-sm text-[var(--muted)]">
          Всего: {total}
        </span>
      </div>
      {error && (
        <p role="alert" className="rounded-xl bg-[var(--danger-soft)] px-3 py-2 text-sm text-[var(--danger)]">
          {error}
        </p>
      )}
      {loading ? (
        <div className="skeleton h-32 w-full" />
      ) : reports.length === 0 ? (
        <p className="card-surface p-5 text-[var(--muted)]">
          Жалоб в этой категории нет.
        </p>
      ) : (
        <div className="space-y-3">
          {reports.map((report) => (
            <article key={report.id} className="card-surface space-y-3 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <p className="font-semibold">{report.subject}</p>
                  <p className="text-xs text-[var(--muted)]">
                    {formatDateTime(report.createdAt)}
                  </p>
                </div>
                <span className="chip">
                  {statusLabel[report.status]}
                </span>
              </div>
              <p className="whitespace-pre-wrap break-words text-sm">
                {report.text}
              </p>
              <div className="grid gap-2 text-sm sm:grid-cols-2">
                <p>
                  <span className="text-[var(--muted)]">От кого: </span>
                  <Link href={`/admin/users/${report.reporter.id}`} target="_blank" className="font-semibold hover:underline">
                    {report.reporter.name} ({report.reporter.email})
                  </Link>
                </p>
                <p>
                  <span className="text-[var(--muted)]">На кого: </span>
                  <Link href={`/admin/users/${report.reported.id}`} target="_blank" className="font-semibold hover:underline">
                    {report.reported.name} ({report.reported.email})
                  </Link>
                </p>
              </div>
              {report.status === "open" && (
                <div className="flex flex-wrap gap-2 border-t border-[var(--line)] pt-3">
                  <button
                    type="button"
                    className="btn btn-success"
                    disabled={busyId !== null}
                    onClick={() => void resolve(report.id, "resolved")}
                  >
                    {busyId === report.id ? "Сохраняем…" : "Решена"}
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger"
                    disabled={busyId !== null}
                    onClick={() => void resolve(report.id, "rejected")}
                  >
                    Отклонить
                  </button>
                </div>
              )}
              {report.status !== "open" && report.resolvedBy && report.resolvedAt && (
                <p className="text-xs text-[var(--muted)]">
                  Обработал: {report.resolvedBy.name} · {formatDateTime(report.resolvedAt)}
                </p>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

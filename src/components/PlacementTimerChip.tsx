"use client";

import { useEffect, useState } from "react";
import { formatPlacementRemaining, hasPlacementTime } from "@/lib/paid-placement";

/**
 * Таймер платного размещения. Тикает раз в секунду и скрывается, когда срок
 * истёк: «0 д. 00:00:00» для просроченного размещения только путает.
 */
export function PlacementTimerChip({
  paidPlacementUntil,
  paidPlacementPausedAt,
}: {
  paidPlacementUntil: string | null;
  paidPlacementPausedAt: string | null;
}) {
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(timer);
  }, []);

  if (!paidPlacementUntil || now === null) return null;

  const active = hasPlacementTime(
    {
      paidPlacementUntil: new Date(paidPlacementUntil),
      paidPlacementPausedAt: paidPlacementPausedAt
        ? new Date(paidPlacementPausedAt)
        : null,
    },
    new Date(now),
  );
  if (!active) return null;

  const remaining = formatPlacementRemaining(
    paidPlacementUntil,
    paidPlacementPausedAt,
    now,
  );
  if (!remaining) return null;

  return (
    <span className="chip">
      {paidPlacementPausedAt ? "Реклама на паузе: " : "Реклама: "}
      {remaining}
    </span>
  );
}

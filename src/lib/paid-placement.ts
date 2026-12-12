const PLACEMENT_DURATION_MS = 10 * 24 * 60 * 60 * 1000;

export type PlacementPeriod = {
  paidPlacementUntil: Date | null;
  paidPlacementPausedAt: Date | null;
};

export function newPlacementPeriod(now: Date, visible: boolean): PlacementPeriod {
  return {
    paidPlacementUntil: new Date(now.getTime() + PLACEMENT_DURATION_MS),
    paidPlacementPausedAt: visible ? null : now,
  };
}

export function transitionPlacementPeriod(
  period: PlacementPeriod,
  visible: boolean,
  now: Date,
): PlacementPeriod {
  const { paidPlacementUntil: until, paidPlacementPausedAt: pausedAt } = period;
  if (!until) return { paidPlacementUntil: null, paidPlacementPausedAt: null };
  if (visible && pausedAt) {
    return {
      paidPlacementUntil: new Date(until.getTime() + Math.max(0, now.getTime() - pausedAt.getTime())),
      paidPlacementPausedAt: null,
    };
  }
  if (!visible && !pausedAt && until > now) {
    return { paidPlacementUntil: until, paidPlacementPausedAt: now };
  }
  return period;
}

export function hasPlacementTime(period: PlacementPeriod, now: Date): boolean {
  if (!period.paidPlacementUntil) return false;
  return period.paidPlacementUntil > (period.paidPlacementPausedAt ?? now);
}

export const DEFAULT_PLACEMENT_DURATION_DAYS = 10;
export const MAX_PLACEMENT_DURATION_DAYS = 365;
const DAY_MS = 24 * 60 * 60 * 1000;

export type PlacementPeriod = {
  paidPlacementUntil: Date | null;
  paidPlacementPausedAt: Date | null;
};

export type PlacementConfirmation = {
  isPaidPlacement: boolean;
  paidPlacementUntil: string | null;
  paidPlacementPausedAt: string | null;
};

export function isPlacementConfirmation(value: unknown): value is PlacementConfirmation {
  if (!value || typeof value !== "object") return false;
  return "isPaidPlacement" in value && typeof value.isPaidPlacement === "boolean" &&
    "paidPlacementUntil" in value && (typeof value.paidPlacementUntil === "string" || value.paidPlacementUntil === null) &&
    "paidPlacementPausedAt" in value && (typeof value.paidPlacementPausedAt === "string" || value.paidPlacementPausedAt === null);
}

export function newPlacementPeriod(now: Date, visible: boolean, durationDays: number): PlacementPeriod {
  return {
    paidPlacementUntil: new Date(now.getTime() + durationDays * DAY_MS),
    paidPlacementPausedAt: visible ? null : now,
  };
}

/**
 * Рекламное размещение продлевает жизнь объявления: без этого оплаченный
 * срок мог истечь вместе с удалением объявления по неактивности.
 */
export function newPlacementListingUpdate(
  now: Date,
  visible: boolean,
  durationDays: number,
): { paidPlacementUntil: Date; paidPlacementPausedAt: Date | null; lastRefreshedAt: Date } {
  return {
    paidPlacementUntil: new Date(now.getTime() + durationDays * DAY_MS),
    paidPlacementPausedAt: visible ? null : now,
    lastRefreshedAt: now,
  };
}

export function parsePlacementDuration(value: unknown): number | undefined {
  if (typeof value !== "string" || !/^[1-9]\d{0,2}$/.test(value)) return undefined;
  const days = Number(value);
  return days <= MAX_PLACEMENT_DURATION_DAYS ? days : undefined;
}

/**
 * Размещение, выданное администратором вручную.
 *
 * Без срока — бессрочное (isPaidPlacement), висит до снятия админом.
 * Со сроком — ведёт себя как оплаченное: истекает и показывает таймер,
 * поэтому флаг isPaidPlacement не ставим, иначе срок никогда не кончится.
 */
export function adminPlacementUpdate(
  now: Date,
  durationDays: number | null,
): {
  isPaidPlacement: boolean;
  paidPlacementUntil: Date | null;
  paidPlacementPausedAt: Date | null;
  lastRefreshedAt: Date;
} {
  return {
    isPaidPlacement: durationDays === null,
    paidPlacementUntil:
      durationDays === null ? null : new Date(now.getTime() + durationDays * DAY_MS),
    paidPlacementPausedAt: null,
    lastRefreshedAt: now,
  };
}

export function formatPlacementDuration(days: number): string {
  const lastTwo = days % 100;
  const last = days % 10;
  const unit = lastTwo >= 11 && lastTwo <= 14 ? "дней"
    : last === 1 ? "день" : last >= 2 && last <= 4 ? "дня" : "дней";
  return `${days} ${unit}`;
}

export function formatPlacementRemaining(until: string, pausedAt: string | null, now: number): string | null {
  const end = Date.parse(until);
  const reference = pausedAt ? Date.parse(pausedAt) : now;
  if (!Number.isFinite(end) || !Number.isFinite(reference)) return null;
  const seconds = Math.ceil(Math.max(0, end - reference) / 1000);
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor(seconds % 86400 / 3600);
  const minutes = Math.floor(seconds % 3600 / 60);
  const remainder = seconds % 60;
  return `${days} д. ${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`;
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
  return { paidPlacementUntil: until, paidPlacementPausedAt: pausedAt };
}

export function hasPlacementTime(period: PlacementPeriod, now: Date): boolean {
  if (!period.paidPlacementUntil) return false;
  return period.paidPlacementUntil > (period.paidPlacementPausedAt ?? now);
}

export type SerializedPlacementPeriod = {
  isPaidPlacement: boolean;
  paidPlacementUntil?: string | null;
  paidPlacementPausedAt?: string | null;
};

/** Рекламное размещение: выданное администратором или оплаченное с баланса. */
export function isPaidPlacementActive(
  listing: SerializedPlacementPeriod,
  now: Date = new Date(),
): boolean {
  if (listing.isPaidPlacement) return true;
  if (!listing.paidPlacementUntil) return false;
  const until = new Date(listing.paidPlacementUntil).getTime();
  if (!Number.isFinite(until)) return false;
  const pausedAt = listing.paidPlacementPausedAt
    ? new Date(listing.paidPlacementPausedAt).getTime()
    : null;
  return until > (pausedAt ?? now.getTime());
}

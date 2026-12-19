export const DEFAULT_LISTING_LIFETIME_DAYS = 31;
export const MAX_LISTING_LIFETIME_DAYS = 365;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Целое число от 1 до 365 или undefined, если значение некорректно. */
export function parseListingLifetimeDays(value: unknown): number | undefined {
  if (typeof value !== "string" || !/^[1-9]\d{0,2}$/.test(value)) return undefined;
  const days = Number(value);
  return days <= MAX_LISTING_LIFETIME_DAYS ? days : undefined;
}

/** Момент, раньше которого объявление считается заброшенным. */
export function listingLifetimeCutoff(now: Date, days: number): Date {
  return new Date(now.getTime() - days * DAY_MS);
}

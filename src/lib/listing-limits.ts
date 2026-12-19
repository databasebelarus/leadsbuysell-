export const DEFAULT_LISTINGS_PER_CATEGORY_LIMIT = 3;
export const MAX_LISTINGS_PER_CATEGORY_LIMIT = 100;

/** Пустая строка — лимит не задан; иначе целое число от 1 до 100. */
export function parseListingsPerCategoryLimit(
  value: unknown,
): number | null | undefined {
  if (value === "") return null;
  if (typeof value !== "string" || !/^[1-9]\d{0,2}$/.test(value)) return undefined;
  const limit = Number(value);
  return limit <= MAX_LISTINGS_PER_CATEGORY_LIMIT ? limit : undefined;
}

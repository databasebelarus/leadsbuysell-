export const PAID_SERVICE_CURRENCIES = ["USD", "EUR", "RUB"] as const;
export type PaidServiceCurrency = (typeof PAID_SERVICE_CURRENCIES)[number];

export function isPaidServiceCurrency(value: unknown): value is PaidServiceCurrency {
  return typeof value === "string" && PAID_SERVICE_CURRENCIES.some((code) => code === value);
}

export function parseServicePrice(value: unknown): number | null | undefined {
  if (value === "") return null;
  if (typeof value !== "string" || !/^(?:0|[1-9]\d{0,6})(?:\.\d{1,2})?$/.test(value)) {
    return undefined;
  }
  const [whole, fraction = ""] = value.split(".");
  const minor = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return minor > 0 && minor <= 100_000_000 ? minor : undefined;
}

export function formatServicePrice(minor: number): string {
  return `${Math.floor(minor / 100)}.${String(minor % 100).padStart(2, "0")}`;
}

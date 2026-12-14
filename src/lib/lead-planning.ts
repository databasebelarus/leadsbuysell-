function parseNonNegative(value: string): number | null {
  if (!value.trim()) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

export function calculateBreakEvenPrice(profit: string, conversion: string): number | null {
  const profitValue = parseNonNegative(profit);
  const conversionValue = parseNonNegative(conversion);
  if (profitValue === null || conversionValue === null || conversionValue > 100) return null;
  const result = profitValue * (conversionValue / 100);
  return Number.isFinite(result) ? result : null;
}

export function calculateSalesPlan(
  sales: string,
  conversion: string,
  price: string,
): { status: "invalid" | "no-conversion" } | { status: "ok"; leads: number; budget: number } {
  const salesValue = parseNonNegative(sales);
  const conversionValue = parseNonNegative(conversion);
  const priceValue = parseNonNegative(price);
  if (
    salesValue === null || !Number.isSafeInteger(salesValue) ||
    conversionValue === null || conversionValue > 100 || priceValue === null
  ) return { status: "invalid" };
  if (conversionValue === 0 && salesValue > 0) return { status: "no-conversion" };

  const leads = salesValue === 0 ? 0 : Math.ceil(salesValue * 100 / conversionValue);
  const budget = leads * priceValue;
  if (!Number.isSafeInteger(leads) || !Number.isFinite(budget)) return { status: "invalid" };
  return { status: "ok", leads, budget };
}

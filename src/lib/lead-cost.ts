export function calculateLeadCost(
  price: string,
  defects: string,
  unreachable: string,
  qualified: string,
): { status: "invalid" | "no-leads" } | { status: "ok"; cost: number } {
  const inputs = [price, defects, unreachable, qualified];
  if (inputs.some((value) => value.trim() === "")) return { status: "invalid" };

  const [priceValue, defectsValue, unreachableValue, qualifiedValue] = inputs.map(Number);
  if (
    inputs.some((value) => !Number.isFinite(Number(value))) ||
    priceValue < 0 ||
    [defectsValue, unreachableValue, qualifiedValue].some((value) => value < 0 || value > 100)
  ) {
    return { status: "invalid" };
  }

  const rate = (1 - defectsValue / 100) * (1 - unreachableValue / 100) * (qualifiedValue / 100);
  if (rate === 0) return { status: "no-leads" };

  const cost = priceValue / rate;
  if (!Number.isFinite(cost)) return { status: "invalid" };
  return { status: "ok", cost };
}

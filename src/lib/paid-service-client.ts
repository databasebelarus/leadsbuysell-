export type PaidServiceKind = "placement" | "bump";

/** Покупка платной услуги с кошелька. Идемпотентность держится на ключе в sessionStorage. */
export async function purchasePaidService(
  listingId: number,
  service: PaidServiceKind,
  amountMinor: number,
  placementDurationDays?: number,
): Promise<void> {
  if (service === "placement" && placementDurationDays === undefined) {
    throw new Error("Срок размещения недоступен. Обновите страницу.");
  }
  const key = `test-wallet-purchase-${listingId}-${service}-${amountMinor}`;
  const id = sessionStorage.getItem(key) ?? crypto.randomUUID();
  sessionStorage.setItem(key, id);
  const response = await fetch("/api/paid-services", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, listingId, service, currency: "USD", amountMinor, placementDurationDays }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status < 500 && response.status !== 401 && response.status !== 403) {
      sessionStorage.removeItem(key);
    }
    if (response.status === 402) {
      document.getElementById("wallet")?.scrollIntoView({ behavior: "smooth" });
    }
    throw new Error(data?.error || "Не удалось оплатить услугу.");
  }
  sessionStorage.removeItem(key);
}

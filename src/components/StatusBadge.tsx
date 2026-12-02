import { statusLabel, listingTypeLabel } from "@/lib/format";

export function TypeBadge({ type }: { type: "buy" | "sell" }) {
  return (
    <span className={`chip ${type === "buy" ? "badge-buy" : "badge-sell"}`}>
      {listingTypeLabel(type)}
    </span>
  );
}

export function StatusBadge({
  status,
}: {
  status: "pending" | "approved" | "rejected";
}) {
  return (
    <span className={`chip badge-${status}`}>{statusLabel(status)}</span>
  );
}

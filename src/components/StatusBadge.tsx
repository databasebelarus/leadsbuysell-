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
  isPaused = false,
}: {
  status: "pending" | "approved" | "rejected";
  isPaused?: boolean;
}) {
  return (
    <span className={`chip ${isPaused ? "badge-paused" : `badge-${status}`}`}>
      {isPaused ? "На паузе" : statusLabel(status)}
    </span>
  );
}

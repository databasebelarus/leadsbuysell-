import Link from "next/link";
import type { Listing } from "@/lib/types";
import { formatDate } from "@/lib/format";
import { TypeBadge } from "./StatusBadge";

export function ListingCard({ listing }: { listing: Listing }) {
  return (
    <Link
      href={`/listings/${listing.id}`}
      className="card-surface rise-in block p-4 transition hover:-translate-y-0.5 hover:border-[#b9cbc2]"
    >
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <TypeBadge type={listing.type} />
        <span className="chip">{listing.category.name}</span>
      </div>
      <h3 className="mb-2 font-[family-name:var(--font-fraunces)] text-xl leading-snug">
        {listing.title}
      </h3>
      <p className="mb-3 line-clamp-3 text-sm leading-relaxed text-[var(--muted)]">
        {listing.description}
      </p>
      <div className="mb-3 flex flex-wrap gap-1.5">
        {listing.locations.slice(0, 3).map((loc) => (
          <span key={loc} className="chip">
            {loc}
          </span>
        ))}
        {listing.locations.length > 3 && (
          <span className="chip">+{listing.locations.length - 3}</span>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted)]">
        <span>
          {listing.user.name}
          {listing.reactionStats ? (
            <>
              {" "}
              · +{listing.reactionStats.positive} / −{listing.reactionStats.negative}
            </>
          ) : null}
        </span>
        <span>{formatDate(listing.createdAt)}</span>
      </div>
    </Link>
  );
}

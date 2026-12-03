import Link from "next/link";
import type { Listing } from "@/lib/types";
import { formatDate } from "@/lib/format";
import { AdminListingControls } from "./AdminListingControls";
import { TypeBadge } from "./StatusBadge";

export function ListingCard({
  listing,
  isAdmin = false,
  onAdminAction,
}: {
  listing: Listing;
  isAdmin?: boolean;
  onAdminAction?: () => void;
}) {
  return (
    <article
      className={`card-surface rise-in overflow-hidden transition hover:-translate-y-0.5 ${
        listing.isPaidPlacement
          ? "paid-placement-card"
          : "hover:border-[#b9cbc2]"
      }`}
    >
      <Link href={`/listings/${listing.id}`} className="block p-4">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <TypeBadge type={listing.type} />
          <span className="chip">{listing.category.name}</span>
          {listing.isPaidPlacement && (
            <span className="chip text-[var(--brand)]">Реклама</span>
          )}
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
      {isAdmin && listing.status === "approved" && (
        <AdminListingControls
          listingId={listing.id}
          onChanged={onAdminAction}
        />
      )}
    </article>
  );
}

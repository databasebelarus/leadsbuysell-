import Link from "next/link";
import type { Listing } from "@/lib/types";
import { formatDate } from "@/lib/format";
import { isPaidPlacementActive } from "@/lib/paid-placement";
import { userProfileHref } from "@/lib/user-links";
import { AdminListingControls } from "./AdminListingControls";
import { TypeBadge } from "./StatusBadge";

export function ListingCard({
  listing,
  isAdmin = false,
  onAdminAction,
  compact = false,
  showPaidPlacementBadge = true,
}: {
  listing: Listing;
  isAdmin?: boolean;
  onAdminAction?: () => void;
  compact?: boolean;
  showPaidPlacementBadge?: boolean;
}) {
  const paidPlacement = isPaidPlacementActive(listing);
  return (
    <article
      className={`card-surface rise-in overflow-hidden transition hover:-translate-y-0.5 ${
        paidPlacement
          ? "paid-placement-card"
          : "hover:border-[#b9cbc2]"
      }`}
    >
      <div className={compact ? "p-3" : "p-4"}>
        <div
          className={`flex flex-wrap items-center ${
            compact ? "mb-2 gap-1.5" : "mb-3 gap-2"
          }`}
        >
          <TypeBadge type={listing.type} />
          <Link
            href={`/categories/${listing.category.slug}`}
            className="chip transition hover:border-[var(--brand)] hover:text-[var(--brand)]"
          >
            {listing.category.name}
          </Link>
          {paidPlacement && showPaidPlacementBadge && (
            <span className="chip text-[var(--brand)]">Реклама</span>
          )}
        </div>
        <Link href={`/listings/${listing.id}`} className="block">
          <h3
            className={`font-[family-name:var(--font-fraunces)] leading-snug ${
              compact ? "mb-1.5 text-lg" : "mb-2 text-xl"
            }`}
          >
            {listing.title}
          </h3>
          <p
            className={`whitespace-pre-wrap break-words text-sm leading-relaxed text-[var(--muted)] ${
              compact ? "mb-2 line-clamp-2" : "mb-3 line-clamp-3"
            }`}
          >
            {listing.description}
          </p>
          <div
            className={`flex flex-wrap gap-1.5 ${
              compact ? "mb-2" : "mb-3"
            }`}
          >
            {listing.locations.slice(0, 3).map((loc) => (
              <span key={loc} className="chip">
                {loc}
              </span>
            ))}
            {listing.locations.length > 3 && (
              <span className="chip">+{listing.locations.length - 3}</span>
            )}
          </div>
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted)]">
          {listing.status === "approved" && !listing.isPaused ? (
            <Link href={userProfileHref(listing.user.id, isAdmin)} className="listing-author-link font-semibold">
              {listing.user.name}
            </Link>
          ) : (
            <span>{listing.user.name}</span>
          )}
          <span>{formatDate(listing.createdAt)}</span>
          {isAdmin && <span>Просмотров: {listing.viewCount}</span>}
        </div>
      </div>
      {isAdmin && (
        <AdminListingControls
          listingId={listing.id}
          status={listing.status}
          isPaused={listing.isPaused}
          onChanged={onAdminAction}
        />
      )}
    </article>
  );
}

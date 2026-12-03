"use client";

import { useEffect, useRef } from "react";

export function ListingViewTracker({ listingId }: { listingId: number }) {
  const trackedListingId = useRef<number | null>(null);

  useEffect(() => {
    if (trackedListingId.current === listingId) return;
    trackedListingId.current = listingId;

    void fetch(`/api/listings/${listingId}/view`, {
      method: "POST",
      keepalive: true,
    }).then((response) => {
      if (!response.ok) {
        console.error(`Не удалось записать просмотр объявления ${listingId}`);
      }
    }).catch((error: unknown) => {
      console.error(`Не удалось записать просмотр объявления ${listingId}`, error);
    });
  }, [listingId]);

  return null;
}

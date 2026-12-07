"use client";

import { useEffect, useRef } from "react";

export function BlogViewTracker({ slug }: { slug: string }) {
  const trackedSlug = useRef<string | null>(null);

  useEffect(() => {
    if (trackedSlug.current === slug) return;
    trackedSlug.current = slug;

    void fetch(`/api/blog/${encodeURIComponent(slug)}/view`, {
      method: "POST",
      keepalive: true,
    })
      .then((response) => {
        if (!response.ok) {
          console.error(`Не удалось записать просмотр статьи ${slug}`);
        }
      })
      .catch((error: unknown) => {
        console.error(`Не удалось записать просмотр статьи ${slug}`, error);
      });
  }, [slug]);

  return null;
}

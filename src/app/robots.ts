import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/api/listings"],
      disallow: [
        "/admin",
        "/dashboard",
        "/login",
        "/register",
        "/profile",
        "/verify-email",
        "/api/",
        "/api/listings/",
      ],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}

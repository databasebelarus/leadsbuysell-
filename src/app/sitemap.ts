import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { SITE_URL } from "@/lib/site";
import { notDeletedWhere } from "@/lib/deleted-listings";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();

  const publicListingWhere = {
    status: "approved" as const,
    isPaused: false,
    ...notDeletedWhere,
  };
  const [categories, listings, blogPosts] = await Promise.all([
    prisma.category.findMany({
      where: { listings: { some: publicListingWhere } },
      select: { slug: true },
      orderBy: { slug: "asc" },
    }),
    prisma.listing.findMany({
      where: publicListingWhere,
      select: { id: true, contentUpdatedAt: true },
      orderBy: { id: "asc" },
    }),
    prisma.blogPost.findMany({
      where: { status: "published" },
      select: { slug: true, updatedAt: true },
      orderBy: { updatedAt: "desc" },
    }),
  ]);

  return [
    { url: new URL("/", SITE_URL).toString() },
    { url: new URL("/catalog", SITE_URL).toString() },
    { url: new URL("/terms", SITE_URL).toString() },
    { url: new URL("/privacy", SITE_URL).toString() },
    {
      url: new URL("/blog", SITE_URL).toString(),
      lastModified: blogPosts[0]?.updatedAt,
      priority: 0.8,
    },
    { url: new URL("/blog/calculators", SITE_URL).toString() },
    { url: new URL("/blog/calculators/lead-cost", SITE_URL).toString() },
    { url: new URL("/blog/calculators/break-even-lead-price", SITE_URL).toString() },
    { url: new URL("/blog/calculators/sales-plan", SITE_URL).toString() },
    ...categories.map((category) => ({
      url: new URL(`/categories/${category.slug}`, SITE_URL).toString(),
    })),
    ...listings.map((listing) => ({
      url: new URL(`/listings/${listing.id}`, SITE_URL).toString(),
      lastModified: listing.contentUpdatedAt ?? undefined,
    })),
    ...blogPosts.map((post) => ({
      url: new URL(`/blog/${post.slug}`, SITE_URL).toString(),
      lastModified: post.updatedAt,
      priority: 0.7,
    })),
  ];
}

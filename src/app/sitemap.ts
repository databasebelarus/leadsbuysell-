import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { SITE_URL } from "@/lib/site";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();

  const listings = await prisma.listing.findMany({
    where: { status: "approved", isPaused: false },
    select: { id: true, updatedAt: true },
    orderBy: { id: "asc" },
  });

  return [
    { url: new URL("/", SITE_URL).toString() },
    ...listings.map((listing) => ({
      url: new URL(`/listings/${listing.id}`, SITE_URL).toString(),
      lastModified: listing.updatedAt,
    })),
  ];
}

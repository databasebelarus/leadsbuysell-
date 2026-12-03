import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { badRequest, getSession } from "@/lib/auth";
import { pickSimilarBuys } from "@/lib/matching";
import { listingPublicInclude, serializeListing } from "@/lib/listings";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const listingId = Number(id);
  if (!Number.isFinite(listingId)) return badRequest("Некорректный id");

  const sell = await prisma.listing.findUnique({
    where: { id: listingId },
    select: { id: true, userId: true, categoryId: true, type: true, status: true, isPaused: true, title: true, description: true, locations: true, createdAt: true },
  });
  if (!sell || sell.type !== "sell") {
    return NextResponse.json({ items: [] });
  }

  const session = await getSession();
  const canView =
    (sell.status === "approved" && !sell.isPaused) ||
    session?.id === sell.userId ||
    session?.role === "admin";
  if (!canView) return NextResponse.json({ items: [] });

  const buys = await prisma.listing.findMany({
    where: { type: "buy", status: "approved", isPaused: false },
    include: listingPublicInclude,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 80,
  });

  const sameCategory = buys.filter((b) => b.categoryId === sell.categoryId);
  const others = buys.filter((b) => b.categoryId !== sell.categoryId);
  const picked = [
    ...pickSimilarBuys(sell, sameCategory, 5),
    ...pickSimilarBuys(sell, others, 5),
  ].slice(0, 5);

  return NextResponse.json({
    items: picked.map((item) => serializeListing(item, Boolean(session))),
  }, {
    headers: session ? { "Cache-Control": "private, no-store" } : undefined,
  });
}

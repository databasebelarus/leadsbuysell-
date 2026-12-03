import { NextResponse } from "next/server";
import { getSession, badRequest } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const listingId = Number(id);
  if (!Number.isInteger(listingId) || listingId <= 0) {
    return badRequest("Некорректный id");
  }

  const [listing, session] = await Promise.all([
    prisma.listing.findUnique({
      where: { id: listingId },
      select: { id: true, userId: true, status: true, isPaused: true },
    }),
    getSession(),
  ]);
  if (
    !listing ||
    listing.status !== "approved" ||
    listing.isPaused ||
    listing.userId === session?.id ||
    session?.role === "admin"
  ) {
    return new NextResponse(null, { status: 204 });
  }

  await prisma.listing.updateMany({
    where: { id: listingId, status: "approved", isPaused: false },
    data: { viewCount: { increment: 1 } },
  });

  return new NextResponse(null, { status: 204 });
}

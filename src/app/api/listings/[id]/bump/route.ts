import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { bumpListing } from "@/lib/listing-bump";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { user, error } = await requireUser();
  if (error) return error;

  const { id } = await params;
  const listingId = Number(id);
  if (!Number.isSafeInteger(listingId) || listingId < 1) {
    return NextResponse.json(
      { error: "Некорректный ID объявления" },
      { status: 400 },
    );
  }

  const result = await bumpListing(listingId, user!.id);
  if (!result.ok) {
    return NextResponse.json(
      { error: result.error, availableAt: result.availableAt },
      { status: result.status },
    );
  }

  return NextResponse.json({ bumpedAt: result.bumpedAt });
}

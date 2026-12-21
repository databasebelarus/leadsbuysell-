import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { queryListings } from "@/lib/listings";

export async function GET(request: Request) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status") as
    | "pending"
    | "approved"
    | "rejected"
    | null;
  const isPausedParam = searchParams.get("isPaused");
  const inPlacementBlock = searchParams.get("inPlacementBlock") === "true";
  const q = searchParams.get("q")?.trim() || undefined;
  const limit = Number(searchParams.get("limit") ?? 50);
  const offset = Number(searchParams.get("offset") ?? 0);

  const result = await queryListings({
    includeContacts: true,
    order: "created",
    q,
    status: status ?? undefined,
    inPlacementBlock,
    isPaused:
      isPausedParam === "true"
        ? true
        : isPausedParam === "false"
          ? false
          : undefined,
    limit: Number.isFinite(limit) ? limit : 50,
    offset: Number.isFinite(offset) ? offset : 0,
  });

  return NextResponse.json(result);
}

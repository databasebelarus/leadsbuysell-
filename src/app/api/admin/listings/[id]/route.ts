import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin, badRequest } from "@/lib/auth";
import { moderationSchema } from "@/lib/validations";
import { listingPublicInclude, serializeListing } from "@/lib/listings";
import { notifyListingIndexNow } from "@/lib/indexnow";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { id } = await params;
  const listingId = Number(id);
  const body = await request.json().catch(() => null);
  const parsed = moderationSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest("Ошибка валидации", parsed.error.flatten());
  }

  if (parsed.data.status === "rejected" && !parsed.data.rejectionReason?.trim()) {
    return badRequest("Укажите причину отклонения");
  }

  const existing = await prisma.listing.findUnique({
    where: { id: listingId },
    select: {
      status: true,
      isPaused: true,
      category: { select: { slug: true } },
    },
  });
  if (!existing) {
    return NextResponse.json({ error: "Не найдено" }, { status: 404 });
  }

  try {
    const listing = await prisma.listing.update({
      where: { id: listingId },
      data: {
        status: parsed.data.status,
        ...(parsed.data.status === "rejected"
          ? { isPaidPlacement: false, isPaused: false }
          : {}),
        rejectionReason:
          parsed.data.status === "rejected"
            ? parsed.data.rejectionReason!.trim()
            : null,
      },
      include: listingPublicInclude,
    });
    const wasPublic = existing.status === "approved" && !existing.isPaused;
    const isPublic = listing.status === "approved" && !listing.isPaused;
    if (wasPublic !== isPublic) {
      await notifyListingIndexNow(listing.id, [listing.category.slug]);
    }
    return NextResponse.json({ listing: serializeListing(listing, true) });
  } catch {
    return NextResponse.json({ error: "Не найдено" }, { status: 404 });
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { id } = await params;
  try {
    const listingId = Number(id);
    const existing = await prisma.listing.findUnique({
      where: { id: listingId },
      select: {
        status: true,
        isPaused: true,
        category: { select: { slug: true } },
      },
    });
    if (!existing) {
      return NextResponse.json({ error: "Не найдено" }, { status: 404 });
    }

    await prisma.listing.delete({ where: { id: listingId } });
    if (existing.status === "approved" && !existing.isPaused) {
      await notifyListingIndexNow(listingId, [existing.category.slug]);
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Не найдено" }, { status: 404 });
  }
}

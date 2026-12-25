import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin, badRequest } from "@/lib/auth";
import { moderationSchema } from "@/lib/validations";
import { listingPublicInclude, serializeListing } from "@/lib/listings";
import { notifyListingIndexNow } from "@/lib/indexnow";
import { lockListing } from "@/lib/paid-service-locking";
import { transitionPlacementPeriod } from "@/lib/paid-placement";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { id } = await params;
  const listingId = Number(id);
  if (!Number.isInteger(listingId) || listingId <= 0) return badRequest("Некорректный ID объявления");
  const body = await request.json().catch(() => null);
  const parsed = moderationSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest("Ошибка валидации", parsed.error.flatten());
  }

  if (parsed.data.status === "rejected" && !parsed.data.rejectionReason?.trim()) {
    return badRequest("Укажите причину отклонения");
  }

  const result = await prisma.$transaction(async (transaction) => {
    await lockListing(transaction, listingId);
    const existing = await transaction.listing.findUnique({
      where: { id: listingId },
    });
    if (!existing) return null;
    const isPaused = parsed.data.status === "rejected" ? false : existing.isPaused;
    const listing = await transaction.listing.update({
      where: { id: listingId },
      data: {
        status: parsed.data.status,
        moderatedAt: new Date(),
        ...(parsed.data.status === "rejected"
          ? { isPaidPlacement: false, isPaused: false }
          : {}),
        rejectionReason:
          parsed.data.status === "rejected"
            ? parsed.data.rejectionReason!.trim()
            : null,
        ...transitionPlacementPeriod(existing, parsed.data.status === "approved" && !isPaused, new Date()),
      },
      include: listingPublicInclude,
    });
    return { existing, listing };
  });
  if (!result) return NextResponse.json({ error: "Не найдено" }, { status: 404 });
  const { existing, listing } = result;
  const wasPublic = existing.status === "approved" && !existing.isPaused;
  const isPublic = listing.status === "approved" && !listing.isPaused;
  if (wasPublic !== isPublic) {
    await notifyListingIndexNow(listing.id, [listing.category.slug]);
  }
  return NextResponse.json({ listing: serializeListing(listing, true) });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { id } = await params;
  const listingId = Number(id);
  if (!Number.isInteger(listingId) || listingId <= 0) return badRequest("Некорректный ID объявления");
  const result = await prisma.$transaction(async (transaction) => {
    await lockListing(transaction, listingId);
    const existing = await transaction.listing.findUnique({
      where: { id: listingId },
      select: {
        status: true,
        isPaused: true,
        category: { select: { slug: true } },
      },
    });
    if (!existing) return { error: NextResponse.json({ error: "Не найдено" }, { status: 404 }) };
    if (await transaction.paidServiceReservation.count({ where: { listingId } })) {
      return { error: NextResponse.json({ error: "Удаление недоступно, пока есть незавершённый платёж" }, { status: 409 }) };
    }
    await transaction.listing.update({
      where: { id: listingId },
      data: {
        deletedAt: new Date(),
        status: "rejected",
        isPaused: false,
        isPaidPlacement: false,
        paidPlacementUntil: null,
        paidPlacementPausedAt: null,
        rejectionReason: null,
      },
    });
    return { existing };
  });
  if ("error" in result) return result.error;
  if (result.existing.status === "approved" && !result.existing.isPaused) {
    await notifyListingIndexNow(listingId, [result.existing.category.slug]);
  }
  return NextResponse.json({ ok: true });
}

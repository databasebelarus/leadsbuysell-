import { NextResponse } from "next/server";
import { badRequest, requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { lockListing } from "@/lib/paid-service-locking";
import {
  adminPlacementUpdate,
  hasPlacementTime,
  parsePlacementDuration,
} from "@/lib/paid-placement";
import { hasFreePlacementSlot, lockPlacementSlots } from "@/lib/paid-placement-slots";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { id } = await params;
  const listingId = Number(id);
  if (!Number.isInteger(listingId) || listingId < 1) {
    return badRequest("Некорректный ID объявления");
  }

  const body = await request.json().catch(() => null);
  if (typeof body?.isPaidPlacement !== "boolean") {
    return badRequest("Укажите состояние рекламного размещения");
  }

  // Срок задаётся только при добавлении. Пустое значение — бессрочное размещение.
  let durationDays: number | null = null;
  if (
    body.isPaidPlacement &&
    body.durationDays !== undefined &&
    body.durationDays !== null
  ) {
    const parsed = parsePlacementDuration(String(body.durationDays));
    if (parsed === undefined) {
      return badRequest("Срок размещения: целое число дней от 1 до 365");
    }
    durationDays = parsed;
  }

  const response = await prisma.$transaction(async (transaction) => {
    await lockListing(transaction, listingId);
    const listing = await transaction.listing.findUnique({ where: { id: listingId } });
    if (!listing) return NextResponse.json({ error: "Объявление не найдено" }, { status: 404 });
    if (listing.status !== "approved") {
      return NextResponse.json({ error: "В рекламный блок можно разместить только одобренное объявление" }, { status: 409 });
    }
    const pending = await transaction.paidServiceReservation.findUnique({
      where: { listingId_service: { listingId, service: "placement" } },
    });
    // Проверяем только при добавлении: иначе админ не сможет снять размещение,
    // у которого уже есть срок.
    if (body.isPaidPlacement && (pending || hasPlacementTime(listing, new Date()))) {
      return NextResponse.json({ error: "Для объявления есть оплаченный срок или незавершённый счёт" }, { status: 409 });
    }
    if (body.isPaidPlacement && !listing.isPaidPlacement) {
      await lockPlacementSlots(transaction);
      if (!(await hasFreePlacementSlot(transaction, new Date()))) {
        return NextResponse.json({ error: "Свободных мест в рекламном блоке нет" }, { status: 409 });
      }
    }
    await transaction.listing.update({
      where: { id: listingId },
      data: body.isPaidPlacement
        ? adminPlacementUpdate(new Date(), durationDays)
        : {
            isPaidPlacement: false,
            paidPlacementUntil: null,
            paidPlacementPausedAt: null,
            lastRefreshedAt: new Date(),
          },
    });
    return null;
  }, { isolationLevel: "ReadCommitted" });
  if (response) return response;

  return NextResponse.json({ isPaidPlacement: body.isPaidPlacement });
}

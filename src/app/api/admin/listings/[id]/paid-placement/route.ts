import { NextResponse } from "next/server";
import { badRequest, requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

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

  const listing = await prisma.listing.findUnique({
    where: { id: listingId },
    select: { id: true, status: true },
  });
  if (!listing) {
    return NextResponse.json({ error: "Объявление не найдено" }, { status: 404 });
  }
  if (listing.status !== "approved") {
    return NextResponse.json(
      { error: "В рекламный блок можно разместить только одобренное объявление" },
      { status: 409 },
    );
  }

  const updated = await prisma.listing.updateMany({
    where: { id: listingId, status: "approved" },
    data: { isPaidPlacement: body.isPaidPlacement },
  });
  if (updated.count !== 1) {
    return NextResponse.json(
      { error: "Статус объявления изменился. Обновите страницу и попробуйте снова." },
      { status: 409 },
    );
  }

  return NextResponse.json({ isPaidPlacement: body.isPaidPlacement });
}

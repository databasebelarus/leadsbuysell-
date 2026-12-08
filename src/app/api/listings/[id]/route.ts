import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession, requireUser, badRequest, forbidden } from "@/lib/auth";
import { listingPauseSchema, listingSchema } from "@/lib/validations";
import { listingPublicInclude, serializeListing } from "@/lib/listings";
import { notifyListingIndexNow } from "@/lib/indexnow";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const listingId = Number(id);
  if (!Number.isFinite(listingId)) return badRequest("Некорректный id");

  const listing = await prisma.listing.findUnique({
    where: { id: listingId },
    include: listingPublicInclude,
  });

  if (!listing) {
    return NextResponse.json({ error: "Не найдено" }, { status: 404 });
  }

  const session = await getSession();
  const isOwner = session?.id === listing.userId;
  const isAdmin = session?.role === "admin";
  if (
    (listing.status !== "approved" || listing.isPaused) &&
    !isOwner &&
    !isAdmin
  ) {
    return NextResponse.json({ error: "Не найдено" }, { status: 404 });
  }

  return NextResponse.json({
    listing: serializeListing(listing, Boolean(session)),
  }, {
    headers: session ? { "Cache-Control": "private, no-store" } : undefined,
  });
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { user, error } = await requireUser();
  if (error) return error;

  const { id } = await params;
  const listingId = Number(id);
  if (!Number.isInteger(listingId) || listingId <= 0) {
    return badRequest("Некорректный id");
  }

  const body = await request.json().catch(() => null);
  const parsed = listingPauseSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest("Ошибка валидации", parsed.error.flatten());
  }

  const existing = await prisma.listing.findUnique({
    where: { id: listingId },
    select: {
      id: true,
      userId: true,
      status: true,
      isPaused: true,
      category: { select: { slug: true } },
    },
  });
  if (!existing) {
    return NextResponse.json({ error: "Не найдено" }, { status: 404 });
  }
  if (existing.userId !== user!.id) {
    return forbidden("Можно менять публикацию только своего объявления");
  }
  if (existing.status !== "approved") {
    return badRequest("Временно снять или возобновить можно только опубликованное объявление");
  }

  const updated = await prisma.listing.updateMany({
    where: { id: listingId, userId: user!.id, status: "approved" },
    data: { isPaused: parsed.data.isPaused },
  });
  if (updated.count === 0) {
    return NextResponse.json(
      { error: "Статус объявления изменился. Обновите страницу." },
      { status: 409 },
    );
  }

  if (existing.isPaused !== parsed.data.isPaused) {
    await notifyListingIndexNow(listingId, [existing.category.slug]);
  }

  return NextResponse.json({ isPaused: parsed.data.isPaused });
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { user, error } = await requireUser();
  if (error) return error;

  const { id } = await params;
  const listingId = Number(id);
  const existing = await prisma.listing.findUnique({
    where: { id: listingId },
    include: { category: { select: { slug: true } } },
  });
  if (!existing) {
    return NextResponse.json({ error: "Не найдено" }, { status: 404 });
  }
  if (existing.userId !== user!.id && user!.role !== "admin") {
    return forbidden();
  }

  const body = await request.json().catch(() => null);
  const parsed = listingSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest("Ошибка валидации", parsed.error.flatten());
  }

  const data = parsed.data;
  const listing = await prisma.listing.update({
    where: { id: listingId },
    data: {
      contentUpdatedAt: new Date(),
      ...(existing.userId === user!.id
        ? { lastRefreshedAt: new Date() }
        : {}),
      categoryId: data.categoryId,
      type: data.type,
      title: data.title,
      description: data.description,
      locations: data.locations,
      contactTelegram: data.contactTelegram || null,
      contactPhone: data.contactPhone || null,
      contactEmail: data.contactEmail || null,
      contactWhatsapp: data.contactWhatsapp || null,
      status: "pending",
      isPaused: false,
      rejectionReason: null,
    },
    include: listingPublicInclude,
  });

  if (existing.status === "approved" && !existing.isPaused) {
    await notifyListingIndexNow(listingId, [
      existing.category.slug,
      listing.category.slug,
    ]);
  }

  return NextResponse.json({ listing: serializeListing(listing, true) });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { user, error } = await requireUser();
  if (error) return error;

  const { id } = await params;
  const listingId = Number(id);
  const existing = await prisma.listing.findUnique({
    where: { id: listingId },
    include: { category: { select: { slug: true } } },
  });
  if (!existing) {
    return NextResponse.json({ error: "Не найдено" }, { status: 404 });
  }
  if (existing.userId !== user!.id && user!.role !== "admin") {
    return forbidden();
  }

  await prisma.listing.delete({ where: { id: listingId } });
  if (existing.status === "approved" && !existing.isPaused) {
    await notifyListingIndexNow(listingId, [existing.category.slug]);
  }
  return NextResponse.json({ ok: true });
}

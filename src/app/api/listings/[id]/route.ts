import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession, requireUser, badRequest, forbidden } from "@/lib/auth";
import { listingPauseSchema, listingSchema } from "@/lib/validations";
import { listingPublicInclude, serializeListing } from "@/lib/listings";
import { notifyListingIndexNow } from "@/lib/indexnow";
import { lockListing } from "@/lib/paid-service-locking";
import { hasPlacementTime, transitionPlacementPeriod } from "@/lib/paid-placement";
import { enqueueModerationNotification } from "@/lib/telegram-moderation";
import { checkCategoryLimit } from "@/lib/listing-category-limit";
import { DELETED_LISTING_RETENTION_MS } from "@/lib/deleted-listings";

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
    listing: serializeListing(listing, Boolean(isOwner || isAdmin)),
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

  const result = await prisma.$transaction(async (transaction) => {
    await lockListing(transaction, listingId);
    const existing = await transaction.listing.findUnique({
      where: { id: listingId },
      include: { category: { select: { slug: true } } },
    });
    if (!existing) return { error: NextResponse.json({ error: "Не найдено" }, { status: 404 }) };
    if (existing.userId !== user!.id) {
      return { error: forbidden("Можно менять публикацию только своего объявления") };
    }
    if (existing.status !== "approved") {
      return { error: badRequest("Временно снять или возобновить можно только опубликованное объявление") };
    }
    const now = new Date();
    const isStopping = parsed.data.isPaused && !existing.isPaused;
    const hasPlacement = isStopping && (existing.isPaidPlacement || hasPlacementTime(existing, now));
    if (hasPlacement) {
      const placement = {
        isPaidPlacement: existing.isPaidPlacement,
        paidPlacementUntil: existing.paidPlacementUntil?.toISOString() ?? null,
        paidPlacementPausedAt: existing.paidPlacementPausedAt?.toISOString() ?? null,
      };
      const confirmed = parsed.data.cancelPlacementConfirmation;
      if (!confirmed || confirmed.isPaidPlacement !== placement.isPaidPlacement ||
          confirmed.paidPlacementUntil !== placement.paidPlacementUntil ||
          confirmed.paidPlacementPausedAt !== placement.paidPlacementPausedAt) {
        return { error: NextResponse.json({
          error: "Подтвердите прекращение рекламного размещения",
          code: "PLACEMENT_CONFIRMATION_REQUIRED",
          placement,
        }, { status: 409 }) };
      }
    }
    await transaction.listing.update({
      where: { id: listingId },
      data: {
        isPaused: parsed.data.isPaused,
        ...(hasPlacement
          ? { isPaidPlacement: false, paidPlacementUntil: null, paidPlacementPausedAt: null }
          : transitionPlacementPeriod(existing, !parsed.data.isPaused, now)),
      },
    });
    return { existing };
  });
  if ("error" in result) return result.error;

  if (result.existing.isPaused !== parsed.data.isPaused) {
    await notifyListingIndexNow(listingId, [result.existing.category.slug]);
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
  const body = await request.json().catch(() => null);
  const parsed = listingSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest("Ошибка валидации", parsed.error.flatten());
  }

  const data = parsed.data;
  const result = await prisma.$transaction(async (transaction) => {
    await lockListing(transaction, listingId);
    const existing = await transaction.listing.findUnique({
      where: { id: listingId },
      include: { category: { select: { slug: true } } },
    });
    if (!existing) return { error: NextResponse.json({ error: "Не найдено" }, { status: 404 }) };
    if (existing.userId !== user!.id && user!.role !== "admin") return { error: forbidden() };
    if (existing.deletedAt) {
      return { error: badRequest("Объявление удалено и не подлежит восстановлению") };
    }
    const limitCheck = await checkCategoryLimit(
      transaction,
      existing.userId,
      data.categoryId,
      listingId,
    );
    if (!limitCheck.allowed) {
      return {
        error: badRequest(
          `В этой категории можно разместить не более ${limitCheck.limit} объявлений. Сейчас у вас ${limitCheck.used}.`,
        ),
      };
    }
    const now = new Date();
    const listing = await transaction.listing.update({
      where: { id: listingId },
      data: {
        contentUpdatedAt: now,
        ...(existing.userId === user!.id ? { lastRefreshedAt: now } : {}),
        categoryId: data.categoryId,
        type: data.type,
        title: data.title,
        description: data.description,
        locations: data.locations,
        contactTelegram: data.contactTelegram || null,
        contactPhone: data.contactPhone || null,
        contactEmail: data.contactEmail || null,
        contactMax: data.contactMax || null,
        status: "pending",
        isPaused: false,
        rejectionReason: null,
        moderatedAt: null,
        ...transitionPlacementPeriod(existing, false, now),
      },
      include: listingPublicInclude,
    });
    if (existing.status !== "pending") {
      await enqueueModerationNotification(transaction, listingId, true);
    }
    return { existing, listing };
  });
  if ("error" in result) return result.error;
  const { existing, listing } = result;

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
  if (!Number.isInteger(listingId) || listingId <= 0) return badRequest("Некорректный id");
  const result = await prisma.$transaction(async (transaction) => {
    await lockListing(transaction, listingId);
    const existing = await transaction.listing.findUnique({
      where: { id: listingId },
      include: { category: { select: { slug: true } } },
    });
    if (!existing) return { error: NextResponse.json({ error: "Не найдено" }, { status: 404 }) };
    if (existing.userId !== user!.id && user!.role !== "admin") return { error: forbidden() };
    const pending = await transaction.paidServiceReservation.count({ where: { listingId } });
    if (pending) {
      return { error: NextResponse.json({ error: "Удаление недоступно, пока есть незавершённый платёж" }, { status: 409 }) };
    }
    const now = new Date();
    await transaction.listing.update({
      where: { id: listingId },
      data: {
        deletedAt: now,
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
  const { existing } = result;
  if (existing.status === "approved" && !existing.isPaused) {
    await notifyListingIndexNow(listingId, [existing.category.slug]);
  }
  return NextResponse.json({
    ok: true,
    retentionDays: Math.round(DELETED_LISTING_RETENTION_MS / (24 * 60 * 60 * 1000)),
  });
}

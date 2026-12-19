import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser, badRequest } from "@/lib/auth";
import { listingSchema } from "@/lib/validations";
import { queryListings, serializeListing } from "@/lib/listings";
import { enqueueModerationNotification } from "@/lib/telegram-moderation";
import { checkCategoryLimit } from "@/lib/listing-category-limit";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const type = searchParams.get("type");
  const categoryId = searchParams.get("category_id");
  const q = searchParams.get("q")?.trim() || undefined;
  const locations = searchParams.getAll("locations").filter(Boolean);
  const locationsCsv = searchParams.get("locations");
  if (locationsCsv && !locations.length) {
    locations.push(...locationsCsv.split("|").map((s) => s.trim()).filter(Boolean));
  }
  const limit = Number(searchParams.get("limit") ?? 12);
  const offset = Number(searchParams.get("offset") ?? 0);
  const mine = searchParams.get("mine") === "1";
  const deleted = searchParams.get("deleted") === "1";
  const status = searchParams.get("status") as
    | "pending"
    | "approved"
    | "rejected"
    | null;
  const isPaidPlacementParam = searchParams.get("is_paid_placement");

  let userId: number | undefined;
  let includeContacts = false;
  if (mine) {
    const { user, error } = await requireUser();
    if (error) return error;
    userId = user!.id;
    includeContacts = true;
  }

  const result = await queryListings({
    type: type === "buy" || type === "sell" ? type : undefined,
    categoryId: categoryId ? Number(categoryId) : undefined,
    locations,
    q,
    status: mine && !deleted ? status ?? undefined : deleted ? undefined : "approved",
    isPaused: mine || deleted ? undefined : false,
    isPaidPlacement:
      isPaidPlacementParam === "true"
        ? true
        : isPaidPlacementParam === "false"
          ? false
          : undefined,
    userId,
    limit: Number.isFinite(limit) ? limit : 12,
    offset: Number.isFinite(offset) ? offset : 0,
    includeContacts,
    includeDeleted: deleted,
    onlyDeleted: deleted,
  });

  return NextResponse.json(result, {
    headers: includeContacts ? { "Cache-Control": "private, no-store" } : undefined,
  });
}

export async function POST(request: Request) {
  const { user, error } = await requireUser();
  if (error) return error;

  const body = await request.json().catch(() => null);
  const parsed = listingSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest("Ошибка валидации", parsed.error.flatten());
  }

  const category = await prisma.category.findUnique({
    where: { id: parsed.data.categoryId },
  });
  if (!category) return badRequest("Категория не найдена");

  const data = parsed.data;
  const listing = await prisma.$transaction(async (transaction) => {
    const limitCheck = await checkCategoryLimit(
      transaction,
      user!.id,
      data.categoryId,
    );
    if (!limitCheck.allowed) {
      return {
        limitError: `В этой категории можно разместить не более ${limitCheck.limit} объявлений. Сейчас у вас ${limitCheck.used}.`,
        created: null,
      };
    }
    const created = await transaction.listing.create({
      data: {
        userId: user!.id,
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
      },
      include: {
        category: { select: { id: true, name: true, slug: true } },
        user: { select: { id: true, name: true } },
      },
    });
    await enqueueModerationNotification(transaction, created.id, false);
    return { created, limitError: null };
  });

  if (listing.limitError || !listing.created) {
    return badRequest(listing.limitError ?? "Не удалось создать объявление");
  }

  return NextResponse.json(
    { listing: serializeListing(listing.created, true) },
    { status: 201 },
  );
}

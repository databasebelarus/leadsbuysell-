import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser, badRequest, forbidden } from "@/lib/auth";
import { listingSchema } from "@/lib/validations";
import {
  listingPublicInclude,
  serializeListing,
  getReactionStats,
} from "@/lib/listings";
import { getSession } from "@/lib/auth";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const listingId = Number(id);
  if (!Number.isFinite(listingId)) return badRequest("Некорректный id");

  const listing = await prisma.listing.findUnique({
    where: { id: listingId },
    include: {
      ...listingPublicInclude,
      reactions: {
        where: { status: "approved" },
        orderBy: { createdAt: "desc" },
        include: {
          author: { select: { id: true, name: true } },
        },
      },
    },
  });

  if (!listing) {
    return NextResponse.json({ error: "Не найдено" }, { status: 404 });
  }

  const session = await getSession();
  const isOwner = session?.id === listing.userId;
  const isAdmin = session?.role === "admin";
  if (listing.status !== "approved" && !isOwner && !isAdmin) {
    return NextResponse.json({ error: "Не найдено" }, { status: 404 });
  }

  const stats = await getReactionStats([listing.userId]);
  return NextResponse.json({
    listing: serializeListing(listing, stats),
  });
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { user, error } = await requireUser();
  if (error) return error;

  const { id } = await params;
  const listingId = Number(id);
  const existing = await prisma.listing.findUnique({ where: { id: listingId } });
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
      categoryId: data.categoryId,
      type: data.type,
      title: data.title,
      description: data.description,
      locations: data.locations,
      contactTelegram: data.contactTelegram || null,
      contactPhone: data.contactPhone || null,
      contactViber: data.contactViber || null,
      contactWhatsapp: data.contactWhatsapp || null,
      status: "pending",
      rejectionReason: null,
    },
    include: listingPublicInclude,
  });

  const stats = await getReactionStats([listing.userId]);
  return NextResponse.json({ listing: serializeListing(listing, stats) });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { user, error } = await requireUser();
  if (error) return error;

  const { id } = await params;
  const listingId = Number(id);
  const existing = await prisma.listing.findUnique({ where: { id: listingId } });
  if (!existing) {
    return NextResponse.json({ error: "Не найдено" }, { status: 404 });
  }
  if (existing.userId !== user!.id && user!.role !== "admin") {
    return forbidden();
  }

  await prisma.listing.delete({ where: { id: listingId } });
  return NextResponse.json({ ok: true });
}

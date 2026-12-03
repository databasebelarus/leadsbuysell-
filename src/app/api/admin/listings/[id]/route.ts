import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin, badRequest } from "@/lib/auth";
import { moderationSchema } from "@/lib/validations";
import { listingPublicInclude, serializeListing, getReactionStats } from "@/lib/listings";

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

  try {
    const listing = await prisma.listing.update({
      where: { id: listingId },
      data: {
        status: parsed.data.status,
        ...(parsed.data.status === "rejected" ? { isPaidPlacement: false } : {}),
        rejectionReason:
          parsed.data.status === "rejected"
            ? parsed.data.rejectionReason!.trim()
            : null,
      },
      include: listingPublicInclude,
    });
    const stats = await getReactionStats([listing.userId]);
    return NextResponse.json({ listing: serializeListing(listing, stats) });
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
    await prisma.listing.delete({ where: { id: Number(id) } });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Не найдено" }, { status: 404 });
  }
}

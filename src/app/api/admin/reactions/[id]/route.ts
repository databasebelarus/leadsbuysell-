import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin, badRequest } from "@/lib/auth";
import { moderationSchema } from "@/lib/validations";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { id } = await params;
  const body = await request.json().catch(() => null);
  const parsed = moderationSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest("Ошибка валидации", parsed.error.flatten());
  }
  if (parsed.data.status === "rejected" && !parsed.data.rejectionReason?.trim()) {
    return badRequest("Укажите причину отклонения");
  }

  try {
    const reaction = await prisma.reaction.update({
      where: { id: Number(id) },
      data: {
        status: parsed.data.status,
        rejectionReason:
          parsed.data.status === "rejected"
            ? parsed.data.rejectionReason!.trim()
            : null,
      },
      include: {
        author: { select: { id: true, name: true } },
        targetUser: { select: { id: true, name: true } },
        listing: { select: { id: true, title: true } },
      },
    });
    return NextResponse.json({ reaction });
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
    await prisma.reaction.delete({ where: { id: Number(id) } });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Не найдено" }, { status: 404 });
  }
}

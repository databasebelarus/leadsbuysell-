import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin, badRequest } from "@/lib/auth";
import { categorySchema } from "@/lib/validations";
import { toSlug } from "@/lib/slug";

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { id } = await params;
  const categoryId = Number(id);
  const body = await request.json().catch(() => null);
  const parsed = categorySchema.safeParse(body);
  if (!parsed.success) {
    return badRequest("Ошибка валидации", parsed.error.flatten());
  }

  const name = parsed.data.name;
  let slug = toSlug(name);
  if (!slug) slug = `category-${categoryId}`;

  const duplicate = await prisma.category.findFirst({
    where: {
      OR: [{ name }, { slug }],
      NOT: { id: categoryId },
    },
  });
  if (duplicate) return badRequest("Категория с таким названием уже есть");

  try {
    const category = await prisma.category.update({
      where: { id: categoryId },
      data: { name, slug },
    });
    return NextResponse.json({ category });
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
  const categoryId = Number(id);
  const count = await prisma.listing.count({ where: { categoryId } });
  if (count > 0) {
    return badRequest(
      `Нельзя удалить: к категории привязано ${count} объявлений. Сначала перенесите или удалите их.`,
    );
  }

  try {
    await prisma.category.delete({ where: { id: categoryId } });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Не найдено" }, { status: 404 });
  }
}

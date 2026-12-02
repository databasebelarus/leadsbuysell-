import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin, badRequest } from "@/lib/auth";
import { categorySchema } from "@/lib/validations";
import { toSlug } from "@/lib/slug";

export async function GET() {
  const categories = await prisma.category.findMany({
    orderBy: { name: "asc" },
    include: { _count: { select: { listings: true } } },
  });
  return NextResponse.json({ categories });
}

export async function POST(request: Request) {
  const { error } = await requireAdmin();
  if (error) return error;

  const body = await request.json().catch(() => null);
  const parsed = categorySchema.safeParse(body);
  if (!parsed.success) {
    return badRequest("Ошибка валидации", parsed.error.flatten());
  }

  const name = parsed.data.name;
  let slug = toSlug(name);
  if (!slug) slug = `category-${Date.now()}`;

  const exists = await prisma.category.findFirst({
    where: { OR: [{ name }, { slug }] },
  });
  if (exists) return badRequest("Категория с таким названием уже есть");

  const category = await prisma.category.create({ data: { name, slug } });
  return NextResponse.json({ category }, { status: 201 });
}

import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { requireAdmin, badRequest } from "@/lib/auth";
import { calculateReadingTime } from "@/lib/blog";
import { notifyBlogIndexNow } from "@/lib/indexnow";
import { prisma } from "@/lib/prisma";
import { blogPostSchema } from "@/lib/validations";

type RouteContext = { params: Promise<{ id: string }> };

async function findPost(id: string) {
  const postId = Number(id);
  if (!Number.isSafeInteger(postId) || postId < 1) return null;
  return prisma.blogPost.findUnique({ where: { id: postId } });
}

export async function GET(_request: Request, { params }: RouteContext) {
  const { error } = await requireAdmin();
  if (error) return error;

  const post = await findPost((await params).id);
  if (!post) return NextResponse.json({ error: "Статья не найдена" }, { status: 404 });
  return NextResponse.json({ post });
}

export async function PATCH(request: Request, { params }: RouteContext) {
  const { error } = await requireAdmin();
  if (error) return error;

  const existing = await findPost((await params).id);
  if (!existing) return NextResponse.json({ error: "Статья не найдена" }, { status: 404 });

  const body: unknown = await request.json().catch(() => null);
  const parsed = blogPostSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest("Проверьте поля статьи", parsed.error.flatten());
  }

  const postData = parsed.data;
  const duplicate = await prisma.blogPost.findFirst({
    where: { slug: postData.slug, id: { not: existing.id } },
    select: { id: true },
  });
  if (duplicate) return NextResponse.json({ error: "Этот slug уже занят" }, { status: 409 });

  if (postData.nicheCategorySlug) {
    const category = await prisma.category.findUnique({
      where: { slug: postData.nicheCategorySlug },
      select: { id: true },
    });
    if (!category) return badRequest("Выбранная категория не найдена");
  }

  const post = await prisma.blogPost.update({
    where: { id: existing.id },
    data: {
      slug: postData.slug,
      title: postData.title,
      excerpt: postData.excerpt,
      content: postData.content,
      coverImage: postData.coverImage || null,
      ...(postData.coverImageAlt !== undefined && { coverImageAlt: postData.coverImageAlt || null }),
      nicheCategorySlug: postData.nicheCategorySlug || null,
      metaTitle: postData.metaTitle || null,
      metaDescription: postData.metaDescription || null,
      faq: postData.faq.length ? postData.faq : Prisma.DbNull,
      status: postData.status,
      readingTimeMin: calculateReadingTime(postData.content),
      publishedAt:
        postData.status === "published"
          ? existing.publishedAt ?? new Date()
          : existing.publishedAt,
    },
    select: {
      id: true,
      slug: true,
      status: true,
      publishedAt: true,
    },
  });

  if (existing.status === "published" || post.status === "published") {
    void notifyBlogIndexNow(existing.slug).catch((notificationError: unknown) => {
      console.error("Blog IndexNow notification failed", notificationError);
    });
    if (post.slug !== existing.slug) {
      void notifyBlogIndexNow(post.slug).catch((notificationError: unknown) => {
        console.error("Blog IndexNow notification failed", notificationError);
      });
    }
  }

  return NextResponse.json({ post });
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  const { error } = await requireAdmin();
  if (error) return error;

  const existing = await findPost((await params).id);
  if (!existing) return NextResponse.json({ error: "Статья не найдена" }, { status: 404 });

  await prisma.blogPost.delete({ where: { id: existing.id } });
  if (existing.status === "published") {
    void notifyBlogIndexNow(existing.slug).catch((notificationError: unknown) => {
      console.error("Blog IndexNow notification failed", notificationError);
    });
  }
  return NextResponse.json({ ok: true });
}

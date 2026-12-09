import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { requireAdmin, badRequest } from "@/lib/auth";
import { calculateReadingTime } from "@/lib/blog";
import { notifyBlogIndexNow } from "@/lib/indexnow";
import { prisma } from "@/lib/prisma";
import { blogPostSchema } from "@/lib/validations";

export async function GET(request: Request) {
  const { error } = await requireAdmin();
  if (error) return error;

  const status = new URL(request.url).searchParams.get("status");
  const where: Prisma.BlogPostWhereInput =
    status === "draft" || status === "published" ? { status } : {};
  const posts = await prisma.blogPost.findMany({
    where,
    select: {
      id: true,
      slug: true,
      title: true,
      excerpt: true,
      status: true,
      publishedAt: true,
      updatedAt: true,
      readingTimeMin: true,
      _count: { select: { dailyViews: true } },
    },
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
  });

  return NextResponse.json({
    posts: posts.map(({ _count, ...post }) => ({
      ...post,
      viewCount: _count.dailyViews,
    })),
  });
}

export async function POST(request: Request) {
  const { error } = await requireAdmin();
  if (error) return error;

  const body: unknown = await request.json().catch(() => null);
  const parsed = blogPostSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest("Проверьте поля статьи", parsed.error.flatten());
  }

  const postData = parsed.data;
  const duplicate = await prisma.blogPost.findUnique({
    where: { slug: postData.slug },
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

  const post = await prisma.blogPost.create({
    data: {
      slug: postData.slug,
      title: postData.title,
      excerpt: postData.excerpt,
      content: postData.content,
      coverImage: postData.coverImage || null,
      coverImageAlt: postData.coverImageAlt || null,
      nicheCategorySlug: postData.nicheCategorySlug || null,
      metaTitle: postData.metaTitle || null,
      metaDescription: postData.metaDescription || null,
      faq: postData.faq.length ? postData.faq : Prisma.DbNull,
      status: postData.status,
      readingTimeMin: calculateReadingTime(postData.content),
      publishedAt: postData.status === "published" ? new Date() : null,
    },
    select: {
      id: true,
      slug: true,
      status: true,
      publishedAt: true,
    },
  });

  if (post.status === "published") {
    void notifyBlogIndexNow(post.slug).catch((notificationError: unknown) => {
      console.error("Blog IndexNow notification failed", notificationError);
    });
  }

  return NextResponse.json({ post }, { status: 201 });
}

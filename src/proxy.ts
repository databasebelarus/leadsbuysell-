import { NextResponse, type NextRequest } from "next/server";
import { getRequestSession } from "@/lib/auth";
import { BLOG_PAGE_SIZE, CATEGORY_PAGE_SIZE, isPageOutOfRange, parsePage } from "@/lib/pagination";
import { prisma } from "@/lib/prisma";

type NotFoundKind = "article" | "blog" | "category" | "listing";

export async function proxy(request: NextRequest) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return NextResponse.next();
  }
  if (
    request.headers.get("next-router-prefetch") === "1" ||
    request.headers.get("purpose") === "prefetch"
  ) {
    return NextResponse.next();
  }

  const segments = request.nextUrl.pathname.split("/").filter(Boolean);
  const [section] = segments;
  if (
    request.nextUrl.pathname === "/blog/calculators" ||
    request.nextUrl.pathname === "/blog/calculators/lead-cost" ||
    request.nextUrl.pathname === "/blog/calculators/break-even-lead-price" ||
    request.nextUrl.pathname === "/blog/calculators/sales-plan"
  ) {
    return NextResponse.next();
  }
  const segment = section === "blog" && segments.length > 2
    ? segments[segments.length - 1]
    : segments[1];
  const headOnly = request.method === "HEAD";
  const page = parsePage(request.nextUrl.searchParams.get("page"));

  if (section === "blog" && !segment) {
    if (request.headers.get("rsc") === "1") return NextResponse.next();
    if (page > 1) {
      const total = await prisma.blogPost.count({ where: { status: "published" } });
      if (isPageOutOfRange(page, total, BLOG_PAGE_SIZE)) {
        return notFoundResponse(headOnly, "blog");
      }
    }
    return NextResponse.next();
  }

  if (!segment) return NextResponse.next();
  let value: string;
  try {
    value = decodeURIComponent(segment);
  } catch {
    return notFoundResponse(headOnly, section === "blog" ? "article" : section === "categories" ? "category" : "listing");
  }

  // Under Partial Prerendering, notFound() can run after streaming starts and leave a 200 status.
  if (section === "blog") {
    const post = await prisma.blogPost.findFirst({
      where: { slug: value, status: "published" },
      select: { id: true },
    });
    return post ? NextResponse.next() : notFoundResponse(headOnly, "article");
  }

  // Preserve Next.js client-navigation responses; full document requests need HTTP 404.
  if (request.headers.get("rsc") === "1") return NextResponse.next();

  if (section === "categories") {
    const category = await prisma.category.findUnique({
      where: { slug: value },
      select: {
        _count: {
          select: { listings: { where: { status: "approved", isPaused: false } } },
        },
      },
    });
    if (!category || isPageOutOfRange(page, category._count.listings, CATEGORY_PAGE_SIZE)) {
      return notFoundResponse(headOnly, "category");
    }
  }

  if (section === "listings") {
    const id = Number(value);
    if (!Number.isSafeInteger(id) || id <= 0 || id > 2147483647) {
      return notFoundResponse(headOnly, "listing");
    }
    const listing = await prisma.listing.findUnique({
      where: { id },
      select: { status: true, isPaused: true, userId: true },
    });
    if (!listing) return notFoundResponse(headOnly, "listing");
    if (listing.status !== "approved" || listing.isPaused) {
      const session = await getRequestSession(request);
      if (session?.id !== listing.userId && session?.role !== "admin") {
        return notFoundResponse(headOnly, "listing");
      }
    }
  }

  return NextResponse.next();
}

function notFoundResponse(headOnly: boolean, kind: NotFoundKind) {
  const details = {
    article: { title: "Статья не найдена", text: "Статья не существует или ещё не опубликована.", href: "/blog", link: "Перейти в блог" },
    blog: { title: "Страница не найдена", text: "Такой страницы блога нет.", href: "/blog", link: "Перейти в блог" },
    category: { title: "Категория не найдена", text: "Категория или её страница не существует.", href: "/catalog", link: "Перейти в каталог" },
    listing: { title: "Объявление не найдено", text: "Объявление не существует или недоступно.", href: "/catalog", link: "Перейти в каталог" },
  }[kind];
  return new Response(
    headOnly
      ? null
      : `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="robots" content="noindex"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${details.title} | LeadsBuySell</title></head><body style="margin:0;padding:48px 20px;font-family:Arial,sans-serif;color:#25282d;background:#f1f2f4"><main style="max-width:720px;margin:0 auto"><h1>${details.title}</h1><p>${details.text}</p><a href="${details.href}" style="color:#4d7c0f">${details.link}</a></main></body></html>`,
    {
      status: 404,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Robots-Tag": "noindex",
      },
    },
  );
}

export const config = {
  matcher: ["/blog", "/blog/:slug+", "/categories/:slug", "/listings/:id"],
};

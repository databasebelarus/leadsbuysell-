import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";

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
  const slugSegment = segments[segments.length - 1];
  if (!slugSegment) return NextResponse.next();

  let slug: string;
  try {
    slug = decodeURIComponent(slugSegment);
  } catch {
    return notFoundResponse(request.method === "HEAD");
  }

  // Under Partial Prerendering, notFound() can run after streaming starts and leave a 200 status.
  const post = await prisma.blogPost.findFirst({
    where: { slug, status: "published" },
    select: { id: true },
  });
  if (post) return NextResponse.next();

  return notFoundResponse(request.method === "HEAD");
}

function notFoundResponse(headOnly: boolean) {
  return new Response(
    headOnly
      ? null
      : '<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="robots" content="noindex"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Статья не найдена | LeadsBuySell</title></head><body style="margin:0;padding:48px 20px;font-family:Arial,sans-serif;color:#25282d;background:#f1f2f4"><main style="max-width:720px;margin:0 auto"><h1>Статья не найдена</h1><p>Статья не существует или ещё не опубликована.</p><a href="/blog" style="color:#4d7c0f">Перейти в блог</a></main></body></html>',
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
  matcher: "/blog/:slug+",
};

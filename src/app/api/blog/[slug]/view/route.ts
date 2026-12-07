import { createHash, randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const VISITOR_COOKIE = "lbs_blog_visitor";
const VISITOR_ID_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  const post = await prisma.blogPost.findFirst({
    where: { slug, status: "published" },
    select: { id: true },
  });
  if (!post) return new NextResponse(null, { status: 204 });

  const session = await getSession();
  if (session?.role === "admin") {
    return new NextResponse(null, { status: 204 });
  }

  const now = new Date();
  const viewedOn = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
  const visitorDate = viewedOn.toISOString().slice(0, 10);
  const cookieValue = request.cookies.get(VISITOR_COOKIE)?.value;
  const visitorId =
    cookieValue && VISITOR_ID_PATTERN.test(cookieValue)
      ? cookieValue
      : randomBytes(32).toString("base64url");
  const visitorHash = createHash("sha256")
    .update(`${visitorId}:${post.id}:${visitorDate}`)
    .digest("hex");

  await prisma.blogPostDailyView.createMany({
    data: [{ postId: post.id, viewedOn, visitorHash }],
    skipDuplicates: true,
  });

  const response = new NextResponse(null, { status: 204 });
  if (visitorId !== cookieValue) {
    response.cookies.set(VISITOR_COOKIE, visitorId, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/api/blog",
      expires: new Date(
        Date.UTC(
          viewedOn.getUTCFullYear(),
          viewedOn.getUTCMonth(),
          viewedOn.getUTCDate() + 1,
        ),
      ),
    });
  }

  return response;
}

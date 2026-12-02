import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";

export async function GET(request: Request) {
  const { error } = await requireAdmin();
  if (error) return error;

  const status = new URL(request.url).searchParams.get("status") as
    | "pending"
    | "approved"
    | "rejected"
    | null;

  const reactions = await prisma.reaction.findMany({
    where: status ? { status } : undefined,
    orderBy: { createdAt: "desc" },
    include: {
      author: { select: { id: true, name: true, email: true } },
      targetUser: { select: { id: true, name: true, email: true } },
      listing: { select: { id: true, title: true, type: true } },
    },
    take: 100,
  });

  return NextResponse.json({ reactions });
}

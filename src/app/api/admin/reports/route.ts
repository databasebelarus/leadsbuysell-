import { NextResponse } from "next/server";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { badRequest, requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const resolveSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(["resolved", "rejected"]),
});

export async function GET(request: Request) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status");
  const limitParam = Number(searchParams.get("limit") ?? 100);
  const limit =
    Number.isInteger(limitParam) && limitParam > 0
      ? Math.min(limitParam, 200)
      : 100;

  const where: Prisma.UserReportWhereInput =
    status === "open"
      ? { status: "open" }
      : status === "resolved"
        ? { status: "resolved" }
        : status === "rejected"
          ? { status: "rejected" }
          : {};

  const [reports, total] = await Promise.all([
    prisma.userReport.findMany({
      where,
      include: {
        reporter: { select: { id: true, name: true, email: true } },
        reported: { select: { id: true, name: true, email: true } },
        resolvedBy: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: limit,
    }),
    prisma.userReport.count({ where }),
  ]);

  return NextResponse.json({ reports, total }, {
    headers: { "Cache-Control": "no-store" },
  });
}

export async function PATCH(request: Request) {
  const { user, error } = await requireAdmin();
  if (error) return error;

  const parsed = resolveSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return badRequest("Укажите статус жалобы");
  }

  const report = await prisma.userReport.findUnique({
    where: { id: parsed.data.id },
  });
  if (!report) {
    return NextResponse.json({ error: "Жалоба не найдена" }, { status: 404 });
  }
  if (report.status !== "open") {
    return NextResponse.json(
      { error: "Жалоба уже обработана" },
      { status: 409 },
    );
  }

  const updated = await prisma.userReport.update({
    where: { id: report.id },
    data: {
      status: parsed.data.status,
      resolvedAt: new Date(),
      resolvedById: user!.id,
    },
  });
  return NextResponse.json({ id: updated.id, status: updated.status });
}

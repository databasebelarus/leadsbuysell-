import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { badRequest, requireUser, unauthorized } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { userReportSchema } from "@/lib/user-reports";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { user, error } = await requireUser();
  if (error) return error;
  if (!user) return unauthorized();

  const { id } = await params;
  const reportedId = Number(id);
  if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(reportedId)) {
    return badRequest("Некорректный пользователь");
  }
  if (reportedId === user.id) {
    return NextResponse.json(
      { error: "Нельзя пожаловаться на самого себя" },
      { status: 409 },
    );
  }

  const parsed = userReportSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message ?? "Проверьте тему и текст жалобы";
    return badRequest(message);
  }

  const reported = await prisma.user.findUnique({
    where: { id: reportedId },
    select: { id: true },
  });
  if (!reported) {
    return NextResponse.json({ error: "Пользователь не найден" }, { status: 404 });
  }

  const existing = await prisma.userReport.findFirst({
    where: { reporterId: user.id, reportedId, status: "open" },
    select: { id: true },
  });
  if (existing) {
    return NextResponse.json(
      { error: "У вас уже есть незакрытая жалоба на этого пользователя" },
      { status: 409 },
    );
  }

  const report = await prisma.userReport.create({
    data: {
      id: randomUUID(),
      reporterId: user.id,
      reportedId,
      subject: parsed.data.subject,
      text: parsed.data.text,
    },
  });

  return NextResponse.json(
    { id: report.id, status: report.status },
    { status: 201 },
  );
}

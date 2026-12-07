import { NextResponse } from "next/server";
import { requireAdmin, badRequest } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { siteAnnouncementSchema } from "@/lib/validations";

const ANNOUNCEMENT_ID = 1;

export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;

  const announcement = await prisma.siteAnnouncement.findUnique({
    where: { id: ANNOUNCEMENT_ID },
    select: { content: true },
  });

  return NextResponse.json({ content: announcement?.content ?? "" });
}

export async function PUT(request: Request) {
  const { error } = await requireAdmin();
  if (error) return error;

  const body: unknown = await request.json().catch(() => null);
  const parsed = siteAnnouncementSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest("Проверьте текст уведомления", parsed.error.flatten());
  }

  const content = parsed.data.content;
  if (!content) {
    await prisma.siteAnnouncement.deleteMany({
      where: { id: ANNOUNCEMENT_ID },
    });
    return NextResponse.json({ content: "" });
  }

  const announcement = await prisma.siteAnnouncement.upsert({
    where: { id: ANNOUNCEMENT_ID },
    create: { id: ANNOUNCEMENT_ID, content },
    update: { content },
    select: { content: true },
  });

  return NextResponse.json({ content: announcement.content });
}

import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { ContactRevealError, revealListingContacts } from "@/lib/contact-reveal";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    return NextResponse.json({ error: "Недопустимый источник запроса" }, { status: 403 });
  }
  const { user, error } = await requireUser();
  if (error) return error;
  const { id } = await params;
  const listingId = Number(id);
  if (!Number.isSafeInteger(listingId) || listingId <= 0 || listingId > 2147483647) {
    return NextResponse.json({ error: "Некорректный ID объявления" }, { status: 400 });
  }
  try {
    const contacts = await revealListingContacts(user!, listingId, request);
    return NextResponse.json({ contacts }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof ContactRevealError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Contact reveal failed", error);
    return NextResponse.json({ error: "Не удалось открыть контакты. Попробуйте позже." }, { status: 503 });
  }
}

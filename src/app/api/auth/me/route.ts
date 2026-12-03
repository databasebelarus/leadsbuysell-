import { NextResponse } from "next/server";
import { createToken, getSession, setAuthCookie } from "@/lib/auth";

export async function GET() {
  const user = await getSession();
  const response = NextResponse.json(
    { user },
    { headers: { "Cache-Control": "no-store" } },
  );

  if (user) {
    const token = await createToken(user);
    setAuthCookie(response, token);
  }

  return response;
}

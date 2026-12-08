import { z } from "zod";
import type { SessionUser } from "@/lib/types";

const sessionResponse = z.object({
  user: z.object({
    id: z.number(),
    email: z.string(),
    name: z.string(),
    role: z.enum(["admin", "user"]),
  }).nullable(),
});

export async function fetchSessionUser(): Promise<SessionUser | null> {
  try {
    const response = await fetch("/api/auth/me");
    if (!response.ok) return null;
    const body = await response.text();
    if (!body.trim()) return null;
    const parsed = sessionResponse.safeParse(JSON.parse(body));
    return parsed.success ? parsed.data.user : null;
  } catch {
    return null;
  }
}

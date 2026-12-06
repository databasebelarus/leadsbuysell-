import { connection } from "next/server";

export async function GET() {
  await connection();

  const key = process.env.INDEXNOW_KEY;
  if (!key) return new Response("Not found", { status: 404 });

  return new Response(key, {
    headers: {
      "Cache-Control": "public, max-age=3600",
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
}

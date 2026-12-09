import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { InvalidBlogImage, MAX_BLOG_IMAGE_BYTES, saveBlogImage } from "@/lib/blog-image";

const MAX_REQUEST_BYTES = MAX_BLOG_IMAGE_BYTES + 64 * 1024;

export async function POST(request: Request) {
  const { error } = await requireAdmin();
  if (error) return error;

  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  try {
    if (!origin || !host || new URL(origin).host !== host) {
      return NextResponse.json({ error: "Недопустимый источник запроса" }, { status: 403 });
    }
  } catch {
    return NextResponse.json({ error: "Недопустимый источник запроса" }, { status: 403 });
  }

  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().startsWith("multipart/form-data;")) {
    return NextResponse.json({ error: "Выберите изображение" }, { status: 400 });
  }
  const declaredSize = Number(request.headers.get("content-length"));
  if (declaredSize > MAX_REQUEST_BYTES) {
    return NextResponse.json({ error: "Изображение слишком большое (максимум 10 МБ)" }, { status: 413 });
  }

  const reader = request.body?.getReader();
  if (!reader) return NextResponse.json({ error: "Файл не получен" }, { status: 400 });
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_REQUEST_BYTES) {
      await reader.cancel();
      return NextResponse.json({ error: "Изображение слишком большое (максимум 10 МБ)" }, { status: 413 });
    }
    chunks.push(value);
  }

  let form: FormData;
  try {
    form = await new Request(request.url, {
      method: "POST",
      headers: { "Content-Type": contentType },
      body: Buffer.concat(chunks),
    }).formData();
  } catch {
    return NextResponse.json({ error: "Не удалось прочитать загруженный файл" }, { status: 400 });
  }
  const file = form.get("file");
  const title = form.get("title");
  if (!(file instanceof File) || typeof title !== "string" || title.length > 255) {
    return NextResponse.json({ error: "Выберите изображение" }, { status: 400 });
  }
  try {
    const url = await saveBlogImage(Buffer.from(await file.arrayBuffer()), title);
    return NextResponse.json({ url }, { status: 201 });
  } catch (uploadError) {
    if (uploadError instanceof InvalidBlogImage) {
      return NextResponse.json({ error: uploadError.message }, { status: 400 });
    }
    console.error("Blog image upload failed", uploadError);
    return NextResponse.json({ error: "Не удалось сохранить изображение на сервере" }, { status: 500 });
  }
}

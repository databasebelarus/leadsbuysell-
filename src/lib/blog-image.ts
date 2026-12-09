import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { toSlug } from "@/lib/slug";

export const MAX_BLOG_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_IMAGE_PIXELS = 40_000_000;
const ALLOWED_FORMATS = new Set(["jpeg", "png", "webp"]);
const FILE_NAME_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*-[a-f0-9]{32}\.webp$/;

export class InvalidBlogImage extends Error {}

function uploadDirectory() {
  const configured = process.env.BLOG_UPLOAD_DIR;
  if (configured) {
    if (!path.isAbsolute(configured)) {
      throw new Error("BLOG_UPLOAD_DIR must be an absolute path");
    }
    return configured;
  }
  return process.env.NODE_ENV === "production"
    ? "/var/www/leadsbuysell/uploads/blog"
    : path.resolve(process.cwd(), "..", "leadsbuysell-uploads", "blog");
}

export async function saveBlogImage(data: Buffer, title: string) {
  if (!data.length || data.length > MAX_BLOG_IMAGE_BYTES) {
    throw new InvalidBlogImage("Размер изображения должен быть не более 10 МБ");
  }
  let output: Buffer;
  try {
    const image = sharp(data, { limitInputPixels: MAX_IMAGE_PIXELS, failOn: "warning", animated: true });
    const metadata = await image.metadata();
    if (!metadata.format || !ALLOWED_FORMATS.has(metadata.format) || (metadata.pages ?? 1) > 1) {
      throw new InvalidBlogImage("Поддерживаются только обычные JPEG, PNG и WebP");
    }
    output = await image.rotate().resize({ width: 1280, withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
  } catch (error) {
    if (error instanceof InvalidBlogImage) throw error;
    throw new InvalidBlogImage("Изображение повреждено или имеет неподдерживаемый формат");
  }

  const prefix = toSlug(title).slice(0, 60).replace(/-+$/, "") || "article";
  const filename = `${prefix}-${randomUUID().replace(/-/g, "")}.webp`;
  const directory = uploadDirectory();
  await mkdir(directory, { recursive: true });
  await writeFile(path.join(directory, filename), output, { flag: "wx" });
  return `/uploads/blog/${filename}`;
}

export async function readBlogImage(filename: string) {
  if (!FILE_NAME_PATTERN.test(filename)) return null;
  try {
    return await readFile(/*turbopackIgnore: true*/ path.join(/*turbopackIgnore: true*/ uploadDirectory(), filename));
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return null;
    throw error;
  }
}

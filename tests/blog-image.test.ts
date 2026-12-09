import assert from "node:assert/strict";
import { mkdtemp, rmdir, unlink } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import sharp from "sharp";
import { GET as getBlogImage } from "../src/app/uploads/blog/[filename]/route";
import { InvalidBlogImage, MAX_BLOG_IMAGE_BYTES, readBlogImage, saveBlogImage } from "../src/lib/blog-image";
import { blogPostSchema } from "../src/lib/validations";

test("blog covers are validated, resized, saved as unique WebP files and read safely", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "blog-image-test-"));
  const previousDirectory = process.env.BLOG_UPLOAD_DIR;
  const files: string[] = [];
  process.env.BLOG_UPLOAD_DIR = directory;
  try {
    for (const format of ["jpeg", "png", "webp"] as const) {
      const input = await sharp({
        create: { width: 1600, height: 900, channels: 3, background: "#ffffff" },
      }).toFormat(format).toBuffer();
      const url = await saveBlogImage(input, "Как купить лиды");
      const filename = path.basename(url);
      files.push(filename);
      assert.match(filename, /^kak-kupit-lidy-[a-f0-9]{32}\.webp$/);
      const saved = await readBlogImage(filename);
      assert.ok(saved);
      const metadata = await sharp(saved).metadata();
      assert.equal(metadata.format, "webp");
      assert.equal(metadata.width, 1280);
      assert.equal(metadata.height, 720);
    }
    assert.equal(new Set(files).size, files.length);
    const response = await getBlogImage(new Request("http://localhost/uploads/blog/test"), {
      params: Promise.resolve({ filename: files[0] }),
    });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-type"), "image/webp");
    assert.equal(response.headers.get("cache-control"), "public, max-age=2592000, immutable");
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), await readBlogImage(files[0]));
    assert.equal(await readBlogImage("../other.webp"), null);
    assert.equal(await readBlogImage(`missing-${"a".repeat(32)}.webp`), null);
    await assert.rejects(saveBlogImage(Buffer.alloc(0), "test"), InvalidBlogImage);
    await assert.rejects(saveBlogImage(Buffer.alloc(MAX_BLOG_IMAGE_BYTES + 1), "test"), InvalidBlogImage);
    await assert.rejects(saveBlogImage(Buffer.from("not an image"), "test"), InvalidBlogImage);
    await assert.rejects(
      saveBlogImage(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>'), "test"),
      InvalidBlogImage,
    );
    const small = await sharp({ create: { width: 200, height: 100, channels: 3, background: "#fff" } }).png().toBuffer();
    const smallUrl = await saveBlogImage(small, "!");
    files.push(path.basename(smallUrl));
    const smallImage = await readBlogImage(path.basename(smallUrl));
    assert.ok(smallImage);
    assert.equal((await sharp(smallImage).metadata()).width, 200);
  } finally {
    if (previousDirectory === undefined) delete process.env.BLOG_UPLOAD_DIR;
    else process.env.BLOG_UPLOAD_DIR = previousDirectory;
    for (const file of files) await unlink(path.join(directory, file));
    await rmdir(directory);
  }
});

test("blog cover alt is optional, trimmed and limited", () => {
  const post = {
    slug: "test",
    title: "Тестовая статья",
    excerpt: "Описание статьи длиной более тридцати символов",
    content: "",
    faq: [],
    status: "draft",
  };
  assert.equal(blogPostSchema.parse(post).coverImageAlt, undefined);
  assert.equal(blogPostSchema.parse({ ...post, coverImageAlt: "  Описание  " }).coverImageAlt, "Описание");
  assert.equal(blogPostSchema.safeParse({ ...post, coverImageAlt: "a".repeat(256) }).success, false);
});

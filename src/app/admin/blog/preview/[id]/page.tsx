import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { parseBlogFaq, renderBlogMarkdown } from "@/lib/blog";
import { formatDate } from "@/lib/format";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = {
  title: "Предпросмотр статьи",
  robots: { index: false, follow: false },
};

export default function BlogPreviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="container">
          <div className="skeleton h-64 w-full" />
        </div>
      }
    >
      <BlogPreviewContent params={params} />
    </Suspense>
  );
}

async function BlogPreviewContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const session = await getSession();
  if (!session || session.role !== "admin") redirect("/login");

  const { id } = await params;
  const postId = Number(id);
  if (!Number.isSafeInteger(postId) || postId < 1) notFound();

  const post = await prisma.blogPost.findUnique({ where: { id: postId } });
  if (!post) notFound();
  const faqs = parseBlogFaq(post.faq);

  return (
    <article className="container max-w-4xl space-y-6">
      <Link href="/admin" className="btn btn-secondary">
        Вернуться в админку
      </Link>
      <p className="chip">Предпросмотр · {post.status === "draft" ? "Черновик" : "Опубликовано"}</p>
      <header className="space-y-3">
        <h1 className="font-[family-name:var(--font-fraunces)] text-3xl leading-tight sm:text-5xl">
          {post.title}
        </h1>
        <p className="text-lg text-[var(--muted)]">{post.excerpt}</p>
        <p className="text-sm text-[var(--muted)]">
          {formatDate(post.updatedAt)} · {post.readingTimeMin} мин. чтения · Редакция LeadsBuySell
        </p>
      </header>
      {post.coverImage && (
        <Image
          src={post.coverImage}
          alt={post.coverImageAlt || post.title}
          width={1200}
          height={630}
          unoptimized
          className="max-h-[480px] w-full rounded-2xl object-cover"
        />
      )}
      <div
        className="blog-content"
        dangerouslySetInnerHTML={{ __html: renderBlogMarkdown(post.content) }}
      />
      {faqs.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-[family-name:var(--font-fraunces)] text-2xl">
            Частые вопросы
          </h2>
          {faqs.map((faq, index) => (
            <details key={`${faq.question}-${index}`} className="card-surface p-4">
              <summary className="cursor-pointer font-semibold">
                {faq.question}
              </summary>
              <p className="mt-3 whitespace-pre-wrap text-[var(--muted)]">
                {faq.answer}
              </p>
            </details>
          ))}
        </section>
      )}
    </article>
  );
}

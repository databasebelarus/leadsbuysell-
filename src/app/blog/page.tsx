import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { formatDate } from "@/lib/format";
import { BLOG_PAGE_SIZE, isPageOutOfRange, parsePage } from "@/lib/pagination";
import { prisma } from "@/lib/prisma";

export const instant = false;

const pageDescription =
  "Практические материалы о лидогенерации, качестве трафика, проверке заявок и B2B-продажах.";

type BlogPageProps = {
  searchParams: Promise<{ page?: string | string[] }>;
};

export async function generateMetadata({
  searchParams,
}: BlogPageProps): Promise<Metadata> {
  const { page: pageParam } = await searchParams;
  const page = parsePage(pageParam);
  return {
    title: { absolute: "Блог и база знаний LeadsBuySell" },
    description: pageDescription,
    alternates: {
      canonical: page === 1 ? "/blog" : `/blog?page=${page}`,
    },
    openGraph: {
      type: "website",
      title: "Блог и база знаний LeadsBuySell",
      description: pageDescription,
      url: `/blog${page === 1 ? "" : `?page=${page}`}`,
    },
  };
}

export default async function BlogPage({ searchParams }: BlogPageProps) {
  await connection();
  const { page: pageParam } = await searchParams;
  const page = parsePage(pageParam);
  const [posts, total] = await Promise.all([
    prisma.blogPost.findMany({
      where: { status: "published" },
      select: {
        id: true,
        slug: true,
        title: true,
        excerpt: true,
        coverImage: true,
        coverImageAlt: true,
        publishedAt: true,
        readingTimeMin: true,
      },
      orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * BLOG_PAGE_SIZE,
      take: BLOG_PAGE_SIZE,
    }),
    prisma.blogPost.count({ where: { status: "published" } }),
  ]);
  const totalPages = Math.ceil(total / BLOG_PAGE_SIZE);
  if (isPageOutOfRange(page, total, BLOG_PAGE_SIZE)) notFound();

  return (
    <div className="container space-y-6">
      <nav aria-label="Хлебные крошки" className="text-sm text-[var(--muted)]">
        <Link href="/" className="hover:text-[var(--brand)]">
          Главная
        </Link>
        <span aria-hidden="true"> → </span>
        <span aria-current="page">Блог</span>
      </nav>

      <header className="space-y-3">
        <p className="text-sm font-semibold text-[var(--brand-name)]">
          Блог и база знаний LeadsBuySell
        </p>
        <h1 className="max-w-3xl font-[family-name:var(--font-fraunces)] text-2xl leading-tight sm:text-3xl">
          Практические материалы о качестве трафика, проверке заявок и
          построении B2B-продаж.
        </h1>
      </header>

      <Link
        href="/blog/calculators"
        className="inline-flex rounded-xl border border-[var(--line)] px-3 py-2 text-sm text-[var(--muted)] hover:border-[var(--line-strong)] hover:text-[var(--brand-name)]"
      >
        Калькуляторы для работы с лидами →
      </Link>

      {posts.length ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {posts.map((post) => (
            <article
              key={post.id}
              className="card-surface flex flex-col gap-3 p-5"
            >
              {post.coverImage && (
                <Link
                  href={`/blog/${post.slug}`}
                  aria-label={`Читать: ${post.title}`}
                  className="overflow-hidden rounded-xl"
                >
                  <Image
                    src={post.coverImage}
                    alt={post.coverImageAlt || post.title}
                    width={1200}
                    height={630}
                    unoptimized
                    className="aspect-[1200/630] w-full object-cover"
                  />
                </Link>
              )}
              <div className="flex items-center gap-2 text-xs text-[var(--muted)]">
                {post.publishedAt && <time dateTime={post.publishedAt.toISOString()}>{formatDate(post.publishedAt)}</time>}
                <span>·</span>
                <span>{post.readingTimeMin} мин. чтения</span>
              </div>
              <h2 className="font-[family-name:var(--font-fraunces)] text-xl leading-snug">
                <Link href={`/blog/${post.slug}`} className="hover:text-[var(--brand-name)]">
                  {post.title}
                </Link>
              </h2>
              <p className="text-sm leading-relaxed text-[var(--muted)]">
                {post.excerpt}
              </p>
              <Link
                href={`/blog/${post.slug}`}
                className="mt-auto font-semibold text-[var(--brand-name)] hover:underline"
              >
                Читать статью →
              </Link>
            </article>
          ))}
        </div>
      ) : (
        <p className="card-surface p-5 text-[var(--muted)]">
          Статьи скоро появятся.
        </p>
      )}

      {totalPages > 1 && (
        <nav aria-label="Страницы блога" className="flex items-center justify-center gap-3">
          {page > 1 && (
            <Link
              className="btn btn-secondary"
              href={`/blog${page === 2 ? "" : `?page=${page - 1}`}`}
              rel="prev"
            >
              Назад
            </Link>
          )}
          <span className="text-sm text-[var(--muted)]">
            Страница {page} из {totalPages}
          </span>
          {page < totalPages && (
            <Link className="btn btn-secondary" href={`/blog?page=${page + 1}`} rel="next">
              Далее
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}

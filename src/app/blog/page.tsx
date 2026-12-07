import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { formatDate } from "@/lib/format";
import { prisma } from "@/lib/prisma";

const PAGE_SIZE = 9;
const pageDescription =
  "Практические материалы о лидогенерации, качестве трафика, проверке заявок и B2B-продажах.";

type BlogPageProps = {
  searchParams: Promise<{ page?: string | string[] }>;
};

function parsePage(value: string | string[] | undefined) {
  const page = Number(Array.isArray(value) ? value[0] : value ?? "1");
  return Number.isSafeInteger(page) && page > 0 ? page : 1;
}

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

export default function BlogPage({ searchParams }: BlogPageProps) {
  return (
    <Suspense
      fallback={
        <div className="container">
          <div className="skeleton h-64 w-full" />
        </div>
      }
    >
      <BlogPageContent searchParams={searchParams} />
    </Suspense>
  );
}

async function BlogPageContent({ searchParams }: BlogPageProps) {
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
        publishedAt: true,
        readingTimeMin: true,
      },
      orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.blogPost.count({ where: { status: "published" } }),
  ]);
  const totalPages = Math.ceil(total / PAGE_SIZE);
  if (page > Math.max(totalPages, 1)) notFound();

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
        <h1 className="max-w-3xl font-[family-name:var(--font-fraunces)] text-3xl leading-tight sm:text-4xl">
          Журнал о лидогенерации и работе с заявками
        </h1>
        <p className="max-w-3xl leading-relaxed text-[var(--muted)]">
          Практические материалы о качестве трафика, проверке заявок и
          построении B2B-продаж.
        </p>
      </header>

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
                    alt=""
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

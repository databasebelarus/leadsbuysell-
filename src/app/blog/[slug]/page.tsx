import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { BlogViewTracker } from "@/components/BlogViewTracker";
import { ListingCard } from "@/components/ListingCard";
import {
  parseBlogFaq,
  safeJsonLd,
  splitBlogMarkdown,
} from "@/lib/blog";
import { formatDate } from "@/lib/format";
import { listingPublicInclude, serializeListing } from "@/lib/listings";
import { prisma } from "@/lib/prisma";
import { SITE_URL } from "@/lib/site";

type ArticlePageProps = { params: Promise<{ slug: string }> };

async function findPublishedPost(slug: string) {
  return prisma.blogPost.findFirst({
    where: { slug, status: "published" },
  });
}

export async function generateMetadata({
  params,
}: ArticlePageProps): Promise<Metadata> {
  await connection();
  const { slug } = await params;
  const post = await findPublishedPost(slug);
  if (!post) notFound();

  const title = `${post.metaTitle || post.title} | Блог LeadsBuySell`;
  const description = post.metaDescription || post.excerpt;
  const canonical = `/blog/${post.slug}`;
  const images = post.coverImage
    ? [{ url: new URL(post.coverImage, SITE_URL).toString(), alt: post.title }]
    : undefined;

  return {
    title: { absolute: title },
    description,
    alternates: { canonical },
    openGraph: {
      type: "article",
      title,
      description,
      url: new URL(canonical, SITE_URL).toString(),
      publishedTime: post.publishedAt?.toISOString(),
      modifiedTime: post.updatedAt.toISOString(),
      images,
    },
    twitter: {
      card: images ? "summary_large_image" : "summary",
      title,
      description,
      images: images?.map((image) => image.url),
    },
  };
}

export default function BlogArticlePage({ params }: ArticlePageProps) {
  return (
    <Suspense
      fallback={
        <div className="container">
          <div className="skeleton h-64 w-full" />
        </div>
      }
    >
      <BlogArticleContent params={params} />
    </Suspense>
  );
}

async function BlogArticleContent({ params }: ArticlePageProps) {
  await connection();
  const { slug } = await params;
  const post = await findPublishedPost(slug);
  if (!post) notFound();

  const [category, relatedPosts] = await Promise.all([
    post.nicheCategorySlug
      ? prisma.category.findUnique({
          where: { slug: post.nicheCategorySlug },
          select: { id: true, name: true, slug: true },
        })
      : null,
    prisma.blogPost.findMany({
      where: { status: "published", id: { not: post.id } },
      select: { id: true, slug: true, title: true, excerpt: true },
      orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
      take: 3,
    }),
  ]);

  const [rawListings, articleChunks] = await Promise.all([
    category
      ? prisma.listing.findMany({
          where: {
            categoryId: category.id,
            status: "approved",
            isPaused: false,
          },
          include: listingPublicInclude,
          orderBy: [{ bumpedAt: "desc" }, { createdAt: "desc" }],
          take: 3,
        })
      : Promise.resolve([]),
    Promise.resolve(splitBlogMarkdown(post.content)),
  ]);
  const listings = rawListings.map((listing) => {
    const serialized = serializeListing(listing, false);
    return {
      ...serialized,
      createdAt: serialized.createdAt.toISOString(),
      updatedAt: serialized.updatedAt.toISOString(),
      bumpedAt: serialized.bumpedAt?.toISOString() ?? null,
    };
  });
  const faqs = parseBlogFaq(post.faq);
  const canonical = new URL(`/blog/${post.slug}`, SITE_URL).toString();
  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Главная", item: SITE_URL },
      {
        "@type": "ListItem",
        position: 2,
        name: "Блог",
        item: new URL("/blog", SITE_URL).toString(),
      },
      { "@type": "ListItem", position: 3, name: post.title, item: canonical },
    ],
  };
  const articleJsonLd = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    description: post.metaDescription || post.excerpt,
    datePublished: post.publishedAt?.toISOString(),
    dateModified: post.updatedAt.toISOString(),
    author: { "@type": "Organization", name: "LeadsBuySell" },
    publisher: {
      "@type": "Organization",
      name: "LeadsBuySell",
      logo: {
        "@type": "ImageObject",
        url: new URL("/favicon-96x96.png", SITE_URL).toString(),
      },
    },
    mainEntityOfPage: canonical,
    ...(post.coverImage
      ? { image: new URL(post.coverImage, SITE_URL).toString() }
      : {}),
  };
  const faqJsonLd = faqs.length
    ? {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((faq) => ({
          "@type": "Question",
          name: faq.question,
          acceptedAnswer: { "@type": "Answer", text: faq.answer },
        })),
      }
    : null;

  return (
    <article className="container max-w-4xl space-y-6">
      <BlogViewTracker slug={post.slug} />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(articleJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(breadcrumbJsonLd) }}
      />
      {faqJsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: safeJsonLd(faqJsonLd) }}
        />
      )}
      <nav aria-label="Хлебные крошки" className="text-sm text-[var(--muted)]">
        <Link href="/" className="hover:text-[var(--brand)]">Главная</Link>
        <span aria-hidden="true"> → </span>
        <Link href="/blog" className="hover:text-[var(--brand)]">Блог</Link>
        <span aria-hidden="true"> → </span>
        <span aria-current="page">{post.title}</span>
      </nav>
      <header className="space-y-4">
        <h1 className="font-[family-name:var(--font-fraunces)] text-3xl leading-tight sm:text-5xl">
          {post.title}
        </h1>
        <p className="text-lg leading-relaxed text-[var(--muted)]">{post.excerpt}</p>
      </header>
      {post.coverImage && (
        <Image
          src={post.coverImage}
          alt={post.title}
          width={1200}
          height={630}
          unoptimized
          className="max-h-[480px] w-full rounded-2xl object-cover"
        />
      )}

      <div className="blog-content" dangerouslySetInnerHTML={{ __html: articleChunks[0] }} />
      {articleChunks[1] && (
        <div className="blog-content" dangerouslySetInnerHTML={{ __html: articleChunks[1] }} />
      )}
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-sm text-[var(--muted)]">
        {post.publishedAt && (
          <time dateTime={post.publishedAt.toISOString()}>
            {formatDate(post.publishedAt)}
          </time>
        )}
        <span>{post.readingTimeMin} мин. чтения</span>
        <span>Редакция LeadsBuySell</span>
      </div>
      {category && (
        <section className="space-y-3" aria-labelledby="niche-listings-heading">
          <h2 id="niche-listings-heading" className="text-2xl font-semibold">
            Актуальные предложения: {category.name}
          </h2>
          {listings.length >= 2 ? (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                {listings.map((listing) => (
                  <ListingCard key={listing.id} listing={listing} compact />
                ))}
              </div>
              <Link
                href={`/catalog?category=${encodeURIComponent(category.slug)}`}
                className="font-semibold text-[var(--brand-name)] hover:underline"
              >
                Смотреть актуальные предложения лидов в этой нише →
              </Link>
            </>
          ) : (
            <Link
              href={`/catalog?category=${encodeURIComponent(category.slug)}`}
              className="btn btn-primary"
            >
              Смотреть актуальные предложения лидов в этой нише →
            </Link>
          )}
        </section>
      )}

      {faqs.length > 0 && (
        <section className="space-y-4" aria-labelledby="blog-faq-heading">
          <h2
            id="blog-faq-heading"
            className="font-[family-name:var(--font-fraunces)] text-2xl"
          >
            Частые вопросы
          </h2>
          <div className="space-y-3">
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
          </div>
        </section>
      )}

      {relatedPosts.length > 0 && (
        <section className="space-y-3" aria-labelledby="related-blog-heading">
          <h2
            id="related-blog-heading"
            className="font-[family-name:var(--font-fraunces)] text-2xl"
          >
            Читайте также
          </h2>
          <div className="grid gap-3 sm:grid-cols-3">
            {relatedPosts.map((related) => (
              <Link
                key={related.id}
                href={`/blog/${related.slug}`}
                className="card-surface p-4 hover:border-[var(--line-strong)]"
              >
                <h3 className="font-semibold">{related.title}</h3>
                <p className="mt-2 line-clamp-3 text-sm text-[var(--muted)]">
                  {related.excerpt}
                </p>
              </Link>
            ))}
          </div>
        </section>
      )}
    </article>
  );
}

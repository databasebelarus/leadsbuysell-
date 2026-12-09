"use client";

import Link from "next/link";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { SITE_TIME_ZONE } from "@/lib/format";
import { toSlug } from "@/lib/slug";
import type { Category } from "@/lib/types";

type PostStatus = "draft" | "published";
type Faq = { question: string; answer: string };
type BlogPostSummary = {
  id: number;
  slug: string;
  title: string;
  excerpt: string;
  status: PostStatus;
  publishedAt: string | null;
  updatedAt: string;
  readingTimeMin: number;
  viewCount: number;
};
type BlogPostEditor = BlogPostSummary & {
  content: string;
  coverImage: string | null;
  coverImageAlt: string | null;
  nicheCategorySlug: string | null;
  metaTitle: string | null;
  metaDescription: string | null;
  faq: Faq[] | null;
};

const EMPTY_EXCERPT =
  "Краткий анонс статьи: опишите, какую практическую пользу и ответы на вопросы получит читатель.";
const FILTERS = [
  { value: "all", label: "Все" },
  { value: "published", label: "Опубликованы" },
  { value: "draft", label: "Черновики" },
] as const;

export function BlogAdmin({ categories }: { categories: Category[] }) {
  const [posts, setPosts] = useState<BlogPostSummary[]>([]);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["value"]>("all");
  const [postId, setPostId] = useState<number | null>(null);
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);
  const [excerpt, setExcerpt] = useState("");
  const [content, setContent] = useState("");
  const [coverImage, setCoverImage] = useState("");
  const [coverImageAlt, setCoverImageAlt] = useState("");
  const [nicheCategorySlug, setNicheCategorySlug] = useState("");
  const [metaTitle, setMetaTitle] = useState("");
  const [metaDescription, setMetaDescription] = useState("");
  const [faqs, setFaqs] = useState<Faq[]>([]);
  const [status, setStatus] = useState<PostStatus>("draft");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const contentRef = useRef<HTMLTextAreaElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const editorVersion = useRef(0);

  const loadPosts = useCallback(async () => {
    const query = filter === "all" ? "" : `?status=${filter}`;
    const response = await fetch(`/api/admin/blog${query}`, {
      cache: "no-store",
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || "Не удалось загрузить статьи");
    }
    return (data.posts ?? []) as BlogPostSummary[];
  }, [filter]);

  const reload = useCallback(async () => {
    try {
      setPosts(await loadPosts());
      setError("");
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Не удалось загрузить статьи",
      );
    } finally {
      setLoading(false);
    }
  }, [loadPosts]);

  useEffect(() => {
    let active = true;
    loadPosts()
      .then((loadedPosts) => {
        if (active) {
          setPosts(loadedPosts);
          setError("");
        }
      })
      .catch((loadError: unknown) => {
        if (active) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Не удалось загрузить статьи",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [loadPosts]);

  function resetForm() {
    editorVersion.current += 1;
    setIsEditorOpen(false);
    setPostId(null);
    setTitle("");
    setSlug("");
    setSlugManuallyEdited(false);
    setExcerpt("");
    setContent("");
    setCoverImage("");
    setCoverImageAlt("");
    setNicheCategorySlug("");
    setMetaTitle("");
    setMetaDescription("");
    setFaqs([]);
    setStatus("draft");
    setError("");
    setNotice("");
  }

  function startNewPost() {
    resetForm();
    setIsEditorOpen(true);
  }

  async function editPost(id: number) {
    const version = ++editorVersion.current;
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/admin/blog/${id}`, {
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Не удалось открыть статью");
      if (version !== editorVersion.current) return;
      editorVersion.current += 1;
      const post: BlogPostEditor = data.post;
      setPostId(post.id);
      setTitle(post.title);
      setSlug(post.slug);
      setSlugManuallyEdited(true);
      setExcerpt(post.excerpt);
      setContent(post.content);
      setCoverImage(post.coverImage ?? "");
      setCoverImageAlt(post.coverImageAlt ?? "");
      setNicheCategorySlug(post.nicheCategorySlug ?? "");
      setMetaTitle(post.metaTitle ?? "");
      setMetaDescription(post.metaDescription ?? "");
      setFaqs(post.faq ?? []);
      setStatus(post.status);
      setIsEditorOpen(true);
      setNotice("");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (loadError) {
      if (version !== editorVersion.current) return;
      setError(
        loadError instanceof Error ? loadError.message : "Не удалось открыть статью",
      );
    }
  }

  async function uploadCover(file: File) {
    if (file.size > 10 * 1024 * 1024) {
      setError("Изображение слишком большое (максимум 10 МБ)");
      return;
    }
    const version = editorVersion.current;
    setUploading(true);
    setError("");
    setNotice("");
    try {
      const body = new FormData();
      body.append("file", file);
      body.append("title", (title || file.name.replace(/\.[^.]+$/, "")).slice(0, 255));
      const response = await fetch("/api/admin/blog/upload", { method: "POST", body });
      const data: unknown = await response.json();
      if (!response.ok) {
        const message = typeof data === "object" && data !== null && "error" in data && typeof data.error === "string"
          ? data.error
          : "Не удалось загрузить изображение";
        throw new Error(message);
      }
      if (typeof data !== "object" || data === null || !("url" in data) || typeof data.url !== "string") {
        throw new Error("Сервер вернул некорректный адрес изображения");
      }
      if (version === editorVersion.current) {
        setCoverImage(data.url);
        setNotice("Обложка загружена. Сохраните статью, чтобы применить её.");
      }
    } catch (uploadError) {
      if (version === editorVersion.current) {
        setError(uploadError instanceof Error ? uploadError.message : "Не удалось загрузить изображение");
      }
    } finally {
      setUploading(false);
    }
  }

  function insertMarkdown(before: string, after = "") {
    const textarea = contentRef.current;
    if (!textarea) return;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selected = content.slice(start, end) || "текст";
    const nextContent =
      content.slice(0, start) + before + selected + after + content.slice(end);
    setContent(nextContent);
    requestAnimationFrame(() => {
      textarea.focus();
      const cursor = start + before.length + selected.length;
      textarea.setSelectionRange(cursor, cursor);
    });
  }

  async function savePost(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await persistPost(status);
  }

  async function publishPost() {
    if (!formRef.current?.reportValidity()) return;
    await persistPost("published");
  }

  async function persistPost(nextStatus: PostStatus) {
    setSaving(true);
    setError("");
    setNotice("");
    const payload = {
      title,
      slug,
      excerpt,
      content,
      coverImage: coverImage || null,
      coverImageAlt: coverImageAlt || null,
      nicheCategorySlug: nicheCategorySlug || null,
      metaTitle: metaTitle || null,
      metaDescription: metaDescription || null,
      faq: faqs.filter((faq) => faq.question.trim() || faq.answer.trim()),
      status: nextStatus,
    };

    try {
      const response = await fetch(
        postId ? `/api/admin/blog/${postId}` : "/api/admin/blog",
        {
          method: postId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const data = await response.json().catch(() => {
        throw new Error(
          response.ok
            ? "Получен некорректный ответ сервера"
            : "Не удалось сохранить статью. Ошибка сервера.",
        );
      });
      if (!response.ok) {
        const fieldError = Object.values(
          data.details?.fieldErrors ?? {},
        ).flat()[0];
        throw new Error(
          typeof fieldError === "string"
            ? fieldError
            : data.error || "Не удалось сохранить статью",
        );
      }
      setPostId(data.post.id);
      setSlug(data.post.slug);
      setSlugManuallyEdited(true);
      setStatus(nextStatus);
      setNotice(
        nextStatus === "published"
          ? "Статья опубликована."
          : "Черновик сохранён.",
      );
      await reload();
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Не удалось сохранить статью",
      );
    } finally {
      setSaving(false);
    }
  }

  async function deletePost(post: BlogPostSummary) {
    if (!confirm(`Удалить статью «${post.title}»?`)) return;
    try {
      const response = await fetch(`/api/admin/blog/${post.id}`, {
        method: "DELETE",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Не удалось удалить статью");
      if (postId === post.id) resetForm();
      await reload();
    } catch (deleteError) {
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : "Не удалось удалить статью",
      );
    }
  }

  return (
    <div className="space-y-5">
      {error && (
        <p role="alert" className="rounded-xl bg-[var(--danger-soft)] px-3 py-2 text-sm text-[var(--danger)]">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="rounded-xl bg-[var(--ok-soft)] px-3 py-2 text-sm text-[var(--ok)]">
          {notice}
        </p>
      )}

      <div className="flex justify-end">
        <button type="button" className="btn btn-primary" onClick={startNewPost}>
          Новая статья
        </button>
      </div>

      {isEditorOpen && (
      <form ref={formRef} onSubmit={savePost} className="card-surface space-y-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-[family-name:var(--font-fraunces)] text-2xl">
            {postId ? "Редактировать статью" : "Новая статья"}
          </h2>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="field">
            <span>Заголовок</span>
            <input
              value={title}
              onChange={(event) => {
                const nextTitle = event.target.value;
                setTitle(nextTitle);
                if (!slugManuallyEdited) setSlug(toSlug(nextTitle));
              }}
              maxLength={255}
              required
            />
          </label>
          <label className="field">
            <span>Slug</span>
            <input
              value={slug}
              onChange={(event) => {
                setSlug(toSlug(event.target.value));
                setSlugManuallyEdited(true);
              }}
              maxLength={255}
              pattern="[a-z0-9]+(-[a-z0-9]+)*"
              required
            />
          </label>
        </div>
        <label className="field">
          <span>Анонс (30–250 символов)</span>
          <textarea
            value={excerpt}
            onChange={(event) => setExcerpt(event.target.value)}
            rows={3}
            minLength={30}
            maxLength={250}
            required
            placeholder={EMPTY_EXCERPT}
          />
          <span className="text-xs text-[var(--muted)]">{excerpt.length}/250</span>
        </label>

        <div className="space-y-2">
          <label htmlFor="blog-content" className="font-semibold">
            Текст статьи (Markdown)
          </label>
          <div className="flex flex-wrap gap-1.5" aria-label="Инструменты форматирования">
            <button type="button" className="btn btn-sm btn-secondary" onClick={() => insertMarkdown("## ", "")}>H2</button>
            <button type="button" className="btn btn-sm btn-secondary" onClick={() => insertMarkdown("### ", "")}>H3</button>
            <button type="button" className="btn btn-sm btn-secondary" onClick={() => insertMarkdown("- ", "")}>Список</button>
            <button type="button" className="btn btn-sm btn-secondary" onClick={() => insertMarkdown("> ", "")}>Цитата</button>
            <button type="button" className="btn btn-sm btn-secondary" onClick={() => insertMarkdown("| Заголовок | Заголовок |\n| --- | --- |\n| Ячейка | Ячейка |\n\n", "")}>Таблица</button>
            <button type="button" className="btn btn-sm btn-secondary" onClick={() => insertMarkdown("[", "](https://)")}>Ссылка</button>
          </div>
          <textarea
            id="blog-content"
            ref={contentRef}
            value={content}
            onChange={(event) => setContent(event.target.value)}
            rows={18}
            maxLength={200_000}
            className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] p-3 font-mono text-sm"
            placeholder={"## Заголовок раздела\n\nТекст статьи..."}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="field">
            <span>Обложка: URL или путь</span>
            <input
              value={coverImage}
              onChange={(event) => setCoverImage(event.target.value)}
              disabled={uploading}
              maxLength={500}
              placeholder="/images/blog/example.jpg"
            />
          </label>
          <label className="field">
            <span>Статус</span>
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value as PostStatus)}
            >
              <option value="draft">Черновик</option>
              <option value="published">Опубликовано</option>
            </select>
          </label>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="field">
            <span>Загрузить обложку</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={uploading}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void uploadCover(file);
              }}
            />
            <span className="text-xs text-[var(--muted)]">
              JPEG, PNG или WebP до 10 МБ. Изображение сохраняется в WebP.
              {uploading && " Загрузка…"}
            </span>
          </label>
          <label className="field">
            <span>Описание обложки (alt)</span>
            <input
              value={coverImageAlt}
              onChange={(event) => setCoverImageAlt(event.target.value)}
              maxLength={255}
              placeholder="Кратко опишите изображение"
            />
            <span className="text-xs text-[var(--muted)]">
              Если не заполнено, используется заголовок статьи.
            </span>
          </label>
        </div>
        {coverImage && (coverImage.startsWith("/") && !coverImage.startsWith("//") || coverImage.startsWith("https://")) && (
          <Image
            src={coverImage}
            alt={coverImageAlt || title || "Обложка статьи"}
            width={400}
            height={210}
            unoptimized
            className="max-h-52 w-auto max-w-full rounded-xl object-contain"
          />
        )}

        <details className="space-y-4 rounded-xl border border-[var(--line)] p-4" open>
          <summary className="cursor-pointer font-semibold">SEO и FAQ</summary>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="field">
              <span>Meta title</span>
              <input
                value={metaTitle}
                onChange={(event) => setMetaTitle(event.target.value)}
                maxLength={255}
              />
            </label>
            <label className="field">
              <span>Категория ниши для перелинковки</span>
              <select
                value={nicheCategorySlug}
                onChange={(event) => setNicheCategorySlug(event.target.value)}
              >
                <option value="">Не выбрана</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.slug}>
                    {category.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="field">
            <span>Meta description</span>
            <textarea
              value={metaDescription}
              onChange={(event) => setMetaDescription(event.target.value)}
              rows={2}
              maxLength={500}
            />
          </label>
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-semibold">Частые вопросы</h3>
              <button
                type="button"
                className="btn btn-sm btn-secondary"
                onClick={() => setFaqs((items) => [...items, { question: "", answer: "" }])}
              >
                Добавить вопрос
              </button>
            </div>
            {faqs.map((faq, index) => (
              <div key={index} className="grid gap-2 rounded-xl bg-[var(--hover-bg)] p-3">
                <input
                  aria-label={`Вопрос ${index + 1}`}
                  value={faq.question}
                  onChange={(event) =>
                    setFaqs((items) =>
                      items.map((item, itemIndex) =>
                        itemIndex === index
                          ? { ...item, question: event.target.value }
                          : item,
                      ),
                    )
                  }
                  maxLength={255}
                  placeholder="Вопрос"
                />
                <textarea
                  aria-label={`Ответ ${index + 1}`}
                  value={faq.answer}
                  onChange={(event) =>
                    setFaqs((items) =>
                      items.map((item, itemIndex) =>
                        itemIndex === index
                          ? { ...item, answer: event.target.value }
                          : item,
                      ),
                    )
                  }
                  maxLength={2000}
                  rows={2}
                  placeholder="Ответ"
                />
                <button
                  type="button"
                  className="btn btn-sm btn-danger justify-self-start"
                  onClick={() => setFaqs((items) => items.filter((_, itemIndex) => itemIndex !== index))}
                >
                  Удалить вопрос
                </button>
              </div>
            ))}
          </div>
        </details>

        <div className="flex flex-wrap items-center gap-2">
          <button type="submit" className="btn btn-primary" disabled={saving || uploading}>
            {saving
              ? "Сохраняем…"
              : status === "published"
                ? "Сохранить изменения"
                : "Сохранить черновик"}
          </button>
          {status === "draft" && (
            <button
              type="button"
              className="btn btn-primary"
              disabled={saving || uploading}
              onClick={() => void publishPost()}
            >
              Опубликовать статью
            </button>
          )}
          {postId && (
            <Link
              href={`/admin/blog/preview/${postId}`}
              className="btn btn-secondary"
              target="_blank"
              rel="noopener noreferrer"
            >
              Предпросмотр
            </Link>
          )}
          {postId && status === "published" && (
            <Link
              href={`/blog/${slug}`}
              className="btn btn-secondary"
              target="_blank"
              rel="noopener noreferrer"
            >
              Открыть публикацию
            </Link>
          )}
        </div>
      </form>
      )}

      <section className="space-y-3">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Фильтр статей">
          {FILTERS.map((item) => (
            <button
              key={item.value}
              type="button"
              className={`btn ${filter === item.value ? "btn-primary" : "btn-secondary"}`}
              aria-pressed={filter === item.value}
              onClick={() => setFilter(item.value)}
            >
              {item.label}
            </button>
          ))}
        </div>
        {loading ? (
          <div className="skeleton h-32 w-full" />
        ) : posts.length ? (
          <div className="space-y-2">
            {posts.map((post) => (
              <article
                key={post.id}
                className="card-surface flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <h3 className="font-semibold">{post.title}</h3>
                  <p className="text-sm text-[var(--muted)]">
                    /blog/{post.slug} · {post.status === "published" ? "Опубликовано" : "Черновик"}
                    {" · Уникальных просмотров: "}
                    {post.viewCount}
                    {post.publishedAt
                      ? ` · ${new Intl.DateTimeFormat("ru-RU", { timeZone: SITE_TIME_ZONE }).format(new Date(post.publishedAt))}`
                      : ""}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {post.status === "published" && (
                    <Link href={`/blog/${post.slug}`} className="btn btn-sm btn-secondary" target="_blank" rel="noopener noreferrer">
                      Открыть
                    </Link>
                  )}
                  <button type="button" className="btn btn-sm btn-secondary" onClick={() => void editPost(post.id)}>
                    Изменить
                  </button>
                  <button type="button" className="btn btn-sm btn-danger" onClick={() => void deletePost(post)}>
                    Удалить
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <p className="card-surface p-4 text-[var(--muted)]">Статей пока нет.</p>
        )}
      </section>
    </div>
  );
}

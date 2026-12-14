import { z } from "zod";
import { containsLink } from "./links";

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Имя слишком короткое").max(100),
  email: z.string().trim().email("Некорректный email").max(255),
  password: z.string().min(6, "Минимум 6 символов").max(100),
  legalAccepted: z
    .boolean()
    .refine((accepted) => accepted, "Примите пользовательское соглашение"),
});

export const loginSchema = z.object({
  email: z.string().trim().email("Некорректный email"),
  password: z.string().min(1, "Введите пароль"),
});

export const resendVerificationSchema = z.object({
  email: z.string().trim().email("Некорректный email").max(255),
});

export const verifyEmailSchema = z.object({
  token: z.string().min(1).max(128),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Введите текущий пароль").max(100),
  newPassword: z.string().min(6, "Минимум 6 символов").max(100),
});

export const listingSchema = z
  .object({
    type: z.enum(["buy", "sell"]),
    categoryId: z.coerce.number().int().positive(),
    title: z.string().trim().min(5, "Минимум 5 символов").max(255),
    description: z
      .string()
      .trim()
      .min(20, "Минимум 20 символов")
      .refine(
        (value) => !containsLink(value),
        "Ссылки в тексте объявления запрещены. Используйте поля контактов.",
      ),
    locations: z
      .array(z.string().trim().min(1))
      .min(1, "Выберите хотя бы одну геопозицию"),
    contactTelegram: z.string().trim().max(100).optional().nullable(),
    contactPhone: z.string().trim().max(50).optional().nullable(),
    contactEmail: z
      .string()
      .trim()
      .max(255)
      .email("Некорректный e-mail")
      .or(z.literal(""))
      .optional()
      .nullable(),
    contactMax: z.string().trim().max(50).optional().nullable(),
  })
  .superRefine((data, ctx) => {
    const hasContact = [
      data.contactTelegram,
      data.contactPhone,
      data.contactEmail,
      data.contactMax,
    ].some((v) => v && v.trim().length > 0);
    if (!hasContact) {
      ctx.addIssue({
        code: "custom",
        message: "Укажите хотя бы один контакт",
        path: ["contactTelegram"],
      });
    }
  });

export const categorySchema = z.object({
  name: z.string().trim().min(2).max(120),
});

export const siteAnnouncementSchema = z.object({
  content: z.string().trim().max(500, "Максимум 500 символов"),
});

export const moderationSchema = z.object({
  status: z.enum(["approved", "rejected"]),
  rejectionReason: z.string().trim().max(255).optional().nullable(),
});

export const listingPauseSchema = z.object({
  isPaused: z.boolean(),
  cancelPlacementConfirmation: z.object({
    isPaidPlacement: z.boolean(),
    paidPlacementUntil: z.string().max(40).nullable(),
    paidPlacementPausedAt: z.string().max(40).nullable(),
  }).optional(),
});

const faqItemSchema = z.object({
  question: z.string().trim().min(3).max(255),
  answer: z.string().trim().min(3).max(2000),
});

function isSafeCoverImage(value: string) {
  if (!value) return true;
  if (value.startsWith("/") && !value.startsWith("//")) return true;
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

export const blogPostSchema = z
  .object({
    slug: z
      .string()
      .trim()
      .min(1)
      .max(255)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug должен быть латиницей"),
    title: z.string().trim().min(5).max(255),
    excerpt: z.string().trim().min(30).max(250),
    content: z.string().max(200_000),
    coverImage: z
      .string()
      .trim()
      .max(500)
      .refine(isSafeCoverImage, "Обложка должна быть HTTPS-ссылкой или локальным путём")
      .optional()
      .nullable(),
    coverImageAlt: z.string().trim().max(255).optional().nullable(),
    nicheCategorySlug: z.string().trim().max(100).optional().nullable(),
    metaTitle: z.string().trim().max(255).optional().nullable(),
    metaDescription: z.string().trim().max(500).optional().nullable(),
    faq: z.array(faqItemSchema).max(20),
    status: z.enum(["draft", "published"]),
  })
  .superRefine((post, ctx) => {
    if (post.status === "published" && post.content.trim().length < 20) {
      ctx.addIssue({
        code: "custom",
        message: "Добавьте текст статьи перед публикацией",
        path: ["content"],
      });
    }
  });

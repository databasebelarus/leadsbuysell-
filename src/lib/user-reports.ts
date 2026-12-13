import { z } from "zod";

export const userReportSchema = z.object({
  subject: z
    .string()
    .trim()
    .min(3, "Тема должна содержать минимум 3 символа")
    .max(100),
  text: z
    .string()
    .trim()
    .min(20, "Текст жалобы должен содержать минимум 20 символов")
    .max(5000),
});

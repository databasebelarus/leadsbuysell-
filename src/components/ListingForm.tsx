"use client";

import { useState } from "react";
import type { Category, Listing } from "@/lib/types";
import { containsLink } from "@/lib/links";
import { LocationPicker } from "./LocationPicker";

type Props = {
  categories: Category[];
  initial?: Listing | null;
  onSaved: (listing: Listing) => void;
};

type FormErrors = Partial<
  Record<
    | "categoryId"
    | "title"
    | "description"
    | "locations"
    | "contact"
    | "contactTelegram"
    | "contactPhone"
    | "contactEmail"
    | "contactMax",
    string
  >
>;

export function ListingForm({ categories, initial, onSaved }: Props) {
  const [type, setType] = useState<"buy" | "sell">(initial?.type ?? "sell");
  const [categoryId, setCategoryId] = useState(
    String(initial?.categoryId ?? categories[0]?.id ?? ""),
  );
  const [title, setTitle] = useState(initial?.title ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [locations, setLocations] = useState<string[]>(initial?.locations ?? []);
  const [contactTelegram, setContactTelegram] = useState(
    initial?.contactTelegram ?? "",
  );
  const [contactPhone, setContactPhone] = useState(initial?.contactPhone ?? "");
  const [contactEmail, setContactEmail] = useState(initial?.contactEmail ?? "");
  const [contactMax, setContactMax] = useState(
    initial?.contactMax ?? "",
  );
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FormErrors>({});
  const [saving, setSaving] = useState(false);
  const [locationPickerKey, setLocationPickerKey] = useState(0);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    const errors: FormErrors = {};
    const numericCategoryId = Number(categoryId);
    if (!Number.isInteger(numericCategoryId) || numericCategoryId <= 0) {
      errors.categoryId = "Выберите категорию.";
    }

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      errors.title = "Введите название объявления.";
    } else if (trimmedTitle.length < 5) {
      errors.title = "Название должно содержать не менее 5 символов.";
    } else if (trimmedTitle.length > 255) {
      errors.title = "Название не должно превышать 255 символов.";
    }

    const trimmedDescription = description.trim();
    if (!trimmedDescription) {
      errors.description = "Введите текст объявления.";
    } else if (trimmedDescription.length < 20) {
      errors.description = "Описание должно содержать не менее 20 символов.";
    } else if (containsLink(trimmedDescription)) {
      errors.description =
        "Ссылки в тексте объявления запрещены. Используйте поля контактов.";
    }

    if (!locations.length) {
      errors.locations = "Выберите хотя бы одну страну.";
    }

    if (
      ![
        contactTelegram,
        contactPhone,
        contactEmail,
        contactMax,
      ].some((value) => value.trim())
    ) {
      errors.contact = "Укажите хотя бы один способ связи.";
    }
    if (contactTelegram.trim().length > 100) {
      errors.contactTelegram = "Telegram не должен превышать 100 символов.";
    }
    if (contactPhone.trim().length > 50) {
      errors.contactPhone = "Телефон не должен превышать 50 символов.";
    }
    if (contactEmail.trim().length > 255) {
      errors.contactEmail = "E-mail не должен превышать 255 символов.";
    } else if (
      contactEmail.trim() &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail.trim())
    ) {
      errors.contactEmail = "Введите корректный e-mail.";
    }
    if (contactMax.trim().length > 50) {
      errors.contactMax = "MAX не должен превышать 50 символов.";
    }

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSaving(true);
    const payload = {
      type,
      categoryId: Number(categoryId),
      title,
      description,
      locations,
      contactTelegram: contactTelegram || null,
      contactPhone: contactPhone || null,
      contactEmail: contactEmail || null,
      contactMax: contactMax || null,
    };

    const res = await fetch(
      initial ? `/api/listings/${initial.id}` : "/api/listings",
      {
        method: initial ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      },
    );
    const data = await res.json();
    setSaving(false);
    if (!res.ok) {
      const fieldMessages = Object.values(
        data.details?.fieldErrors ?? {},
      ).flat();
      setError(
        fieldMessages[0] || data.error || "Не удалось сохранить объявление.",
      );
      return;
    }
    if (!initial) {
      setType("sell");
      setCategoryId(String(categories[0]?.id ?? ""));
      setTitle("");
      setDescription("");
      setLocations([]);
      setContactTelegram("");
      setContactPhone("");
      setContactEmail("");
      setContactMax("");
      setFieldErrors({});
      setLocationPickerKey((key) => key + 1);
    }
    onSaved(data.listing);
  }

  return (
    <form onSubmit={submit} noValidate className="card-surface space-y-4 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h2 className="font-[family-name:var(--font-fraunces)] text-2xl">
          {initial ? "Редактировать объявление" : "Новое объявление"}
        </h2>
        <p className="max-w-md text-xs leading-relaxed text-[var(--muted)]">
          На площадке запрещена публикация лидов, связанных с военными
          структурами, данных, полученных незаконным путём (утечки,
          несанкционированный сбор), а также любой информации о закрытых
          организациях и силовых ведомствах.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={`btn ${type === "buy" ? "btn-primary" : "btn-secondary"}`}
          onClick={() => setType("buy")}
        >
          Куплю
        </button>
        <button
          type="button"
          className={`btn ${type === "sell" ? "btn-primary" : "btn-secondary"}`}
          onClick={() => setType("sell")}
        >
          Продам
        </button>
      </div>

      <div className="field">
        <label htmlFor="categoryId">Категория / раздел</label>
        <select
          id="categoryId"
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
          required
          aria-invalid={Boolean(fieldErrors.categoryId)}
          aria-describedby={
            fieldErrors.categoryId ? "category-error" : undefined
          }
        >
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        {fieldErrors.categoryId && (
          <p id="category-error" className="text-sm text-[var(--danger)]">
            {fieldErrors.categoryId}
          </p>
        )}
      </div>

      <div className="field">
        <label htmlFor="title">Название объявления</label>
        <input
          id="title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
          minLength={5}
          maxLength={255}
          aria-invalid={Boolean(fieldErrors.title)}
          aria-describedby={fieldErrors.title ? "title-error" : undefined}
        />
        {fieldErrors.title && (
          <p id="title-error" className="text-sm text-[var(--danger)]">
            {fieldErrors.title}
          </p>
        )}
      </div>

      <div className="field">
        <label htmlFor="description">Текст объявления</label>
        <textarea
          id="description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          required
          minLength={20}
          placeholder="Опишите лиды, стоимость, объём и условия…"
          aria-invalid={Boolean(fieldErrors.description)}
          aria-describedby={
            fieldErrors.description
              ? "description-error description-hint"
              : "description-hint"
          }
        />
        <p id="description-hint" className="text-sm text-[var(--muted)]">
          Не добавляйте ссылки в текст; для связи используйте поля контактов ниже.
        </p>
        {fieldErrors.description && (
          <p id="description-error" className="text-sm text-[var(--danger)]">
            {fieldErrors.description}
          </p>
        )}
      </div>

      <div>
        <p className="mb-2 text-sm font-semibold">
          Геопозиция лидов (можно выбрать несколько стран)
        </p>
        <LocationPicker
          key={locationPickerKey}
          value={locations}
          onChange={setLocations}
        />
        {fieldErrors.locations && (
          <p className="mt-2 text-sm text-[var(--danger)]">
            {fieldErrors.locations}
          </p>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="field">
          <label htmlFor="tg">Telegram</label>
          <input
            id="tg"
            value={contactTelegram}
            onChange={(e) => setContactTelegram(e.target.value)}
            placeholder="@username"
            maxLength={100}
          />
          {fieldErrors.contactTelegram && (
            <p className="text-sm text-[var(--danger)]">
              {fieldErrors.contactTelegram}
            </p>
          )}
        </div>
        <div className="field">
          <label htmlFor="phone">Телефон</label>
          <input
            id="phone"
            value={contactPhone}
            onChange={(e) => setContactPhone(e.target.value)}
            placeholder="+7…"
            maxLength={50}
          />
          {fieldErrors.contactPhone && (
            <p className="text-sm text-[var(--danger)]">
              {fieldErrors.contactPhone}
            </p>
          )}
        </div>
        <div className="field">
          <label htmlFor="contactEmail">E-mail</label>
          <input
            id="contactEmail"
            type="email"
            value={contactEmail}
            onChange={(e) => setContactEmail(e.target.value)}
            placeholder="name@example.com"
            maxLength={255}
          />
          {fieldErrors.contactEmail && (
            <p className="text-sm text-[var(--danger)]">
              {fieldErrors.contactEmail}
            </p>
          )}
        </div>
        <div className="field">
          <label htmlFor="max">MAX</label>
          <input
            id="max"
            value={contactMax}
            onChange={(e) => setContactMax(e.target.value)}
            maxLength={50}
          />
          {fieldErrors.contactMax && (
            <p className="text-sm text-[var(--danger)]">
              {fieldErrors.contactMax}
            </p>
          )}
        </div>
      </div>
      {fieldErrors.contact && (
        <p className="text-sm text-[var(--danger)]">{fieldErrors.contact}</p>
      )}

      {error && (
        <p
          role="alert"
          className="rounded-xl bg-[var(--danger-soft)] px-3 py-2 text-sm text-[var(--danger)]"
        >
          {error}
        </p>
      )}

      <button type="submit" className="btn btn-primary w-full sm:w-auto" disabled={saving}>
        {saving ? "Сохранение…" : initial ? "Сохранить" : "Отправить на модерацию"}
      </button>
    </form>
  );
}

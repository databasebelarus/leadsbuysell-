import { parseLocations } from "./locations";

export function formatDate(value: string | Date) {
  const date = typeof value === "string" ? new Date(value) : value;
  return new Intl.DateTimeFormat("ru-RU", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function formatDateTime(value: string | Date) {
  const date = typeof value === "string" ? new Date(value) : value;
  return new Intl.DateTimeFormat("ru-RU", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(date);
}

export function formatCountryCode(countryCode: string) {
  return (
    new Intl.DisplayNames(["ru"], { type: "region" }).of(countryCode) ??
    countryCode
  );
}

export function listingTypeLabel(type: "buy" | "sell") {
  return type === "buy" ? "Куплю" : "Продам";
}

export function statusLabel(status: "pending" | "approved" | "rejected") {
  switch (status) {
    case "pending":
      return "На модерации";
    case "approved":
      return "Опубликовано";
    case "rejected":
      return "Отклонено";
  }
}

export function telegramHref(value: string) {
  const cleaned = value.replace(/^@/, "").replace(/^https?:\/\/t\.me\//i, "");
  return `https://t.me/${cleaned}`;
}

export function phoneDigits(value: string) {
  return value.replace(/[^\d+]/g, "");
}

export function viberHref(value: string) {
  const digits = phoneDigits(value).replace(/^\+/, "");
  return `viber://chat?number=${digits}`;
}

export function whatsappHref(value: string) {
  const digits = phoneDigits(value).replace(/^\+/, "");
  return `https://wa.me/${digits}`;
}

export function asLocationList(value: unknown) {
  return parseLocations(value);
}

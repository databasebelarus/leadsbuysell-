"use client";

import { useState } from "react";
import { ContactButtons } from "./ContactButtons";

type Contacts = {
  telegram: string | null;
  phone: string | null;
  email: string | null;
  max: string | null;
};

function isContacts(value: unknown): value is Contacts {
  if (!value || typeof value !== "object") return false;
  return ["telegram", "phone", "email", "max"].every((key) =>
    key in value && (typeof value[key as keyof typeof value] === "string" || value[key as keyof typeof value] === null),
  );
}

export function ContactRevealControl({ listingId }: { listingId: number }) {
  const [contacts, setContacts] = useState<Contacts | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function reveal() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/listings/${listingId}/contacts`, { method: "POST", cache: "no-store" });
      const data: unknown = await response.json();
      if (!response.ok) {
        throw new Error(
          data && typeof data === "object" && "error" in data && typeof data.error === "string"
            ? data.error : "Не удалось открыть контакты",
        );
      }
      if (!data || typeof data !== "object" || !("contacts" in data) || !isContacts(data.contacts)) {
        throw new Error("Получен некорректный ответ при открытии контактов");
      }
      setContacts(data.contacts);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Не удалось открыть контакты");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-2">
      {contacts ? (
        Object.values(contacts).some(Boolean)
          ? <ContactButtons {...contacts} />
          : <p className="text-sm text-[var(--muted)]">Контакты не указаны.</p>
      ) : (
        <button type="button" className="btn btn-primary" onClick={() => void reveal()} disabled={loading}>
          {loading ? "Открываем…" : "Показать контакты"}
        </button>
      )}
      {error && <p role="alert" className="text-sm text-[var(--danger)]">{error}</p>}
    </div>
  );
}

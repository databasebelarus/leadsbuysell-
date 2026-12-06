"use client";

import { useEffect, useState } from "react";

type Props = {
  telegram?: string | null;
  phone?: string | null;
  email?: string | null;
  whatsapp?: string | null;
};

function telegramAccountLabel(value: string) {
  const linkedAccount = value
    .trim()
    .match(/^(?:https?:\/\/)?(?:www\.)?t\.me\/([^/?#]+)/i)?.[1];
  const account = (linkedAccount ?? value.trim()).replace(/^@/, "");

  return account.startsWith("+") ? account : `@${account}`;
}

export function ContactButtons({ telegram, phone, email, whatsapp }: Props) {
  const [copyNotice, setCopyNotice] = useState<{ success: boolean } | null>(
    null,
  );

  useEffect(() => {
    if (!copyNotice) return;

    const timeoutId = window.setTimeout(() => setCopyNotice(null), 2200);
    return () => window.clearTimeout(timeoutId);
  }, [copyNotice]);

  const items = [
    telegram
      ? {
          key: "telegram",
          service: "Telegram",
          contact: telegramAccountLabel(telegram),
          className: "contact-button--telegram",
        }
      : null,
    phone
      ? {
          key: "phone",
          service: "Телефон",
          contact: phone,
          className: "contact-button--phone",
        }
      : null,
    email
      ? {
          key: "email",
          service: "E-mail",
          contact: email,
          className: "contact-button--email",
        }
      : null,
    whatsapp
      ? {
          key: "whatsapp",
          service: "WhatsApp",
          contact: whatsapp,
          className: "contact-button--whatsapp",
        }
      : null,
  ].filter(Boolean) as Array<{
    key: string;
    service: string;
    contact: string;
    className: string;
  }>;

  if (!items.length) return null;

  async function copyContact(contact: string) {
    try {
      await navigator.clipboard.writeText(contact);
      setCopyNotice({ success: true });
    } catch (error) {
      console.error("Не удалось скопировать контакт", error);
      setCopyNotice({ success: false });
    }
  }

  return (
    <>
      <div className="flex flex-wrap gap-2">
        {items.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => void copyContact(item.contact)}
            aria-label={`Скопировать контакт ${item.service}: ${item.contact}`}
            className={`btn contact-button ${item.className}`}
          >
            <span className="min-w-0 truncate">
              <span className="font-semibold">{item.service}:</span>{" "}
              {item.contact}
            </span>
          </button>
        ))}
      </div>
      {copyNotice && (
        <div
          role={copyNotice.success ? "status" : "alert"}
          className="pointer-events-none fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] px-4 py-3 text-sm font-semibold text-[var(--ink)] shadow-xl"
        >
          {copyNotice.success ? "Скопировано" : "Не удалось скопировать контакт"}
        </div>
      )}
    </>
  );
}

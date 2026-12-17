"use client";

import { useState } from "react";

const ENCODED_CONTACT_EMAIL = "bGVhZHNidXlzZWxsZXJAZ21haWwuY29t";

function decodeContactEmail() {
  return atob(ENCODED_CONTACT_EMAIL);
}

type Props = {
  className?: string;
};

export function LegalContactEmail({ className }: Props) {
  const [email, setEmail] = useState<string | null>(null);

  if (email) {
    return (
      <a href={`mailto:${email}`} className={className}>
        {email}
      </a>
    );
  }

  return (
    <button
      type="button"
      onClick={() => setEmail(decodeContactEmail())}
      className={className}
      aria-label="Показать email администрации"
    >
      Показать email
    </button>
  );
}

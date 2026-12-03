"use client";

import { useMemo, useState } from "react";
import { COUNTRY_OPTIONS } from "@/lib/locations";

type Props = {
  value: string[];
  onChange: (next: string[]) => void;
};

export function LocationPicker({ value, onChange }: Props) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);

  const options = useMemo(() => {
    const q = query.trim().toLowerCase();
    return COUNTRY_OPTIONS.filter((country) =>
      q ? country.toLowerCase().includes(q) : true,
    );
  }, [query]);

  function toggle(country: string) {
    if (value.includes(country)) {
      onChange(value.filter((selected) => selected !== country));
    } else {
      onChange([...value, country]);
    }
  }

  return (
    <div
      className="space-y-3"
      onBlur={(event) => {
        const nextTarget = event.relatedTarget;
        if (
          !(nextTarget instanceof Node) ||
          !event.currentTarget.contains(nextTarget)
        ) {
          setOpen(false);
        }
      }}
    >
      <button
        type="button"
        className="btn btn-secondary flex w-full items-center justify-between text-left"
        aria-expanded={open}
        aria-controls="country-options"
        onClick={() => setOpen((current) => !current)}
      >
        <span>
          {value.length ? `Выбрано стран: ${value.length}` : "Выбрать страны"}
        </span>
        <span aria-hidden="true">{open ? "−" : "+"}</span>
      </button>

      {open && (
        <div
          id="country-options"
          className="space-y-3 rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] p-3"
        >
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Найти страну…"
            aria-label="Найти страну"
            className="min-h-11 w-full rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] px-3"
          />
          <div className="max-h-56 space-y-1 overflow-y-auto">
            {options.map((country) => (
              <label
                key={country}
                className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 hover:bg-[var(--hover-bg)]"
              >
                <input
                  type="checkbox"
                  checked={value.includes(country)}
                  onChange={() => toggle(country)}
                />
                <span>{country}</span>
              </label>
            ))}
            {!options.length && (
              <p className="p-2 text-sm text-[var(--muted)]">
                Страна не найдена
              </p>
            )}
          </div>
        </div>
      )}

      {value.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {value.map((country) => (
            <button
              key={country}
              type="button"
              className="chip min-h-10 border border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand-dark)]"
              aria-label={`Убрать ${country}`}
              onClick={() => toggle(country)}
            >
              {country} ×
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

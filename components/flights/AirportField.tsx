"use client";

import { useEffect, useId, useState } from "react";
import type { Airport } from "@/lib/flights/airports";

export type Place = { iata: string; city: string };

export function AirportField({
  label,
  value,
  onChange,
  className = "",
}: {
  label: string;
  value: Place | null;
  onChange: (p: Place | null) => void;
  className?: string;
}) {
  const id = useId();
  const shown = value ? `${value.city} (${value.iata})` : "";
  const [text, setText] = useState(shown);
  const [options, setOptions] = useState<Airport[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  useEffect(() => {
    if (value) setText(`${value.city} (${value.iata})`);
  }, [value]);

  useEffect(() => {
    if (!open || !text || text === shown) return setOptions([]);
    const ctl = new AbortController();
    fetch(`/api/airports?q=${encodeURIComponent(text)}`, { signal: ctl.signal })
      .then((r) => r.json())
      .then((rows: Airport[]) => {
        setOptions(rows);
        setActive(0);
      })
      .catch(() => {});
    return () => ctl.abort();
  }, [text, open, shown]);

  function pick(a: Airport) {
    onChange({ iata: a.iata, city: a.city });
    setText(`${a.city} (${a.iata})`);
    setOpen(false);
  }

  return (
    <div className={`relative bg-surface px-4 py-3 ${className}`}>
      <label htmlFor={id} className="block text-xs font-semibold text-faint">
        {label}
      </label>
      <input
        id={id}
        role="combobox"
        aria-expanded={open && options.length > 0}
        aria-controls={`${id}-list`}
        autoComplete="off"
        className="w-full bg-transparent text-base text-text outline-none"
        placeholder="City or airport"
        value={text}
        onFocus={(e) => {
          setOpen(true);
          e.target.select();
        }}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onChange={(e) => {
          setText(e.target.value);
          setOpen(true);
          if (value) onChange(null);
        }}
        onKeyDown={(e) => {
          if (!options.length) return;
          if (e.key === "ArrowDown") setActive((i) => Math.min(i + 1, options.length - 1));
          else if (e.key === "ArrowUp") setActive((i) => Math.max(i - 1, 0));
          else if (e.key === "Enter") pick(options[active]);
          else return;
          e.preventDefault();
        }}
      />
      {open && options.length > 0 ? (
        <ul
          id={`${id}-list`}
          role="listbox"
          className="absolute inset-x-0 top-full z-30 mt-1 max-h-72 overflow-auto rounded-lg border border-edge bg-surface py-1 shadow-xl"
        >
          {options.map((a, i) => (
            <li key={a.iata} role="option" aria-selected={i === active}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(a)}
                className={`flex w-full items-center justify-between gap-3 px-4 py-2 text-left ${i === active ? "bg-surface-2" : ""}`}
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm text-text">{a.city}</span>
                  <span className="block truncate text-xs text-faint">{a.name}</span>
                </span>
                <span className="font-mono text-xs text-dim">{a.iata}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

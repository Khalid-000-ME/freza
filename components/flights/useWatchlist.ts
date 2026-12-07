"use client";

import { useCallback, useEffect, useState } from "react";

export type Watch = {
  key: string;
  from: { iata: string; city: string };
  to: { iata: string; city: string };
  date: string;
  cabin: string;
  savedPrice: number;
  lastPrice: number;
  lastAt: number;
};

const STORE = "freza-watch";

/** Tracked routes live in this browser only. No account, no server record. */
export function useWatchlist() {
  const [items, setItems] = useState<Watch[]>([]);

  useEffect(() => {
    try {
      setItems(JSON.parse(localStorage.getItem(STORE) ?? "[]"));
    } catch {
      /* storage blocked or corrupt: start empty */
    }
  }, []);

  const update = useCallback((fn: (prev: Watch[]) => Watch[]) => {
    setItems((prev) => {
      const next = fn(prev);
      try {
        localStorage.setItem(STORE, JSON.stringify(next));
      } catch {
        /* private window: keep for this visit */
      }
      return next;
    });
  }, []);

  return {
    items,
    toggle: (w: Watch) =>
      update((p) => (p.some((x) => x.key === w.key) ? p.filter((x) => x.key !== w.key) : [w, ...p].slice(0, 12))),
    remove: (key: string) => update((p) => p.filter((x) => x.key !== key)),
    observe: useCallback(
      (key: string, price: number, at: number) =>
        update((p) => p.map((x) => (x.key === key ? { ...x, lastPrice: price, lastAt: at } : x))),
      [update],
    ),
  };
}

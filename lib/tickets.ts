"use client";

import { useCallback, useEffect, useState } from "react";

/**
 * Tickets: a record of a booking, kept in this browser beside
 * the wallet that paid for it. The payment itself is a real devnet mUSDC
 * transfer; the ticket is not an airline booking.
 */
export type DemoTicket = {
  id: string;
  wallet: string;
  productId: string;
  from: string;
  to: string;
  date: string;
  cabin: string;
  airline: string;
  flightNumbers: string[];
  departs: string;
  arrives: string;
  seats: number;
  /** USD per seat, from the saved fare search. */
  pricePerSeat: number;
  /** What the hold pays at the fare on the day of booking. */
  holdValueAtBooking: number;
  /** The fare when it was frozen, per seat. */
  heldFare?: number;
  /** The cheapest fare on the day of booking, per seat (sampled). */
  fareAtBooking?: number;
  signature: string;
  bookedAt: number;
  /** Six-character booking reference, for the boarding pass. */
  reference: string;
  /** The freeze was paid out when this ticket was booked (or collected later). */
  paidOut?: boolean;
};

const KEY = "freza-tickets";

/** Bookings from here on paid the freeze out at booking. Older ones only left a deposit. */
const PAID_AT_BOOKING_SINCE = 1796694982;

function readAll(): DemoTicket[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? "[]") as DemoTicket[];
    return list.map((t) => (t.paidOut === undefined && t.bookedAt >= PAID_AT_BOOKING_SINCE ? { ...t, paidOut: true } : t));
  } catch {
    return [];
  }
}

export function referenceFrom(signature: string): string {
  return signature.replace(/[^A-HJ-NP-Z2-9]/g, "").slice(0, 6).padEnd(6, "X");
}

/** Tickets booked by this wallet in this browser. */
/** One ticket by id, from this browser. Undefined while loading, null if missing. */
export function useTicket(id: string) {
  const [t, setT] = useState<DemoTicket | null | undefined>(undefined);
  useEffect(() => setT(readAll().find((x) => x.id === id) ?? null), [id]);
  return t;
}

export function useTickets(wallet: string | null) {
  const [all, setAll] = useState<DemoTicket[]>([]);
  useEffect(() => setAll(readAll()), []);
  const add = useCallback((t: DemoTicket) => {
    const next = [t, ...readAll()];
    localStorage.setItem(KEY, JSON.stringify(next));
    setAll(next);
  }, []);
  const remove = useCallback((id: string) => {
    const next = readAll().filter((t) => t.id !== id);
    localStorage.setItem(KEY, JSON.stringify(next));
    setAll(next);
  }, []);
  const update = useCallback((id: string, patch: Partial<DemoTicket>) => {
    const next = readAll().map((t) => (t.id === id ? { ...t, ...patch } : t));
    localStorage.setItem(KEY, JSON.stringify(next));
    setAll(next);
  }, []);
  return { tickets: wallet ? all.filter((t) => t.wallet === wallet) : [], all, add, remove, update };
}

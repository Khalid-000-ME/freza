import { promises as fs } from "node:fs";
import path from "node:path";
import { requireAsset } from "@/config/assets";
import { searchFlights, type FlightOffer } from "@/lib/flights/serpapi.cjs";
import type { LockProduct } from "@/lib/products";

/*
 * Today's real fare, for booking. A booking pays the freeze out at the fare on
 * the day you book, so that fare must be real: one live Google Flights search
 * per route per day, saved to disk so every booking that day (and a server
 * restart) reuses it. At most one search a route a day, whatever the traffic.
 */

const DIR = path.join(process.cwd(), "data", "booking-fares");

export type BookingFare = {
  /** The cheapest fare today, per seat. Payouts are valued at this. */
  fare: number;
  offers: FlightOffer[];
  fetchedAt: number;
  /** UTC day the search belongs to. */
  day: string;
};

export class BookingFareError extends Error {}

const inflight = new Map<string, Promise<BookingFare>>();

export async function bookingFare(product: LockProduct): Promise<BookingFare> {
  const q = requireAsset(product.assetId).fareQuery;
  const day = new Date().toISOString().slice(0, 10);
  const key = `${q.origin}-${q.destination}-${q.departureDate}-${q.cabin}-${day}`;
  const file = path.join(DIR, `${key}.json`);

  const saved = await fs
    .readFile(file, "utf8")
    .then((t) => JSON.parse(t) as BookingFare)
    .catch(() => null);
  if (saved) return saved;

  /* Two bookings at once share the one search. */
  const running = inflight.get(key);
  if (running) return running;
  const run = (async () => {
    if (!process.env.SERPAPI_API_KEY) throw new BookingFareError("Today's fare can't be read: no fare search key is set.");
    let offers: FlightOffer[];
    try {
      offers = (await searchFlights({ from: q.origin, to: q.destination, date: q.departureDate, cabin: q.cabin })).offers;
    } catch (e) {
      throw new BookingFareError(`Today's fare can't be read right now (${e instanceof Error ? e.message : "search failed"}).`);
    }
    if (offers.length === 0) throw new BookingFareError("No flights found for this route today.");
    const result: BookingFare = {
      fare: Math.min(...offers.map((o) => o.price)),
      offers: offers.slice().sort((a, b) => a.price - b.price),
      fetchedAt: Math.floor(Date.now() / 1000),
      day,
    };
    await fs.mkdir(DIR, { recursive: true });
    await fs.writeFile(file, JSON.stringify(result));
    return result;
  })();
  inflight.set(key, run);
  try {
    return await run;
  } finally {
    inflight.delete(key);
  }
}

export type FlightSegment = {
  from: string;
  to: string;
  departs: string;
  arrives: string;
  airline: string;
  flightNumber: string;
};
export type FlightOffer = {
  id: string;
  /** USD, per person. */
  price: number;
  durationMins: number;
  stops: number;
  via: string[];
  airline: string;
  logo: string;
  segments: FlightSegment[];
};
export type PriceInsights = {
  level: string | null;
  typicalRange: number[] | null;
  lowest: number | null;
  history: Array<{ t: number; price: number }>;
};
export type Cabin = "ECONOMY" | "PREMIUM_ECONOMY" | "BUSINESS" | "FIRST";
export type FlightQuery = { from: string; to: string; date: string; cabin?: Cabin };
export type FlightResults = {
  offers: FlightOffer[];
  insights: PriceInsights | null;
  fetchedAt: number;
  raw: string;
};
export class FlightSearchError extends Error {
  code: "no-key" | "bad-key" | "quota" | "network" | "upstream";
}
export const CABINS: Record<Cabin, string>;
export function searchFlights(q: FlightQuery, opts?: { key?: string }): Promise<FlightResults>;
export function parseOffers(body: unknown): FlightOffer[];
export function parseInsights(body: unknown): PriceInsights | null;
export function scrub(body: Record<string, unknown>, key: string): string;

/**
 * Large airports with scheduled service, from OurAirports (public domain,
 * ourairports.com/data). Rows: [iata, city, name, country, lat, lon].
 */
import rows from "@/data/airports.json";

export type Airport = {
  iata: string;
  city: string;
  name: string;
  country: string;
  lat: number;
  lon: number;
};

export const AIRPORTS: Airport[] = (rows as [string, string, string, string, number, number][]).map(
  ([iata, city, name, country, lat, lon]) => ({ iata, city, name, country, lat, lon }),
);

const BY_CODE = new Map(AIRPORTS.map((a) => [a.iata, a]));

export function airport(iata: string): Airport | undefined {
  return BY_CODE.get(iata.toUpperCase());
}

/** Exact code first, then city, then airport name. */
export function findAirports(query: string, limit = 7): Airport[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const score = (a: Airport) =>
    a.iata.toLowerCase() === q ? 0 : a.city.toLowerCase().startsWith(q) ? 1 : a.name.toLowerCase().includes(q) ? 2 : 9;
  return AIRPORTS.map((a) => [score(a), a] as const)
    .filter(([s]) => s < 9)
    .sort((a, b) => a[0] - b[0])
    .slice(0, limit)
    .map(([, a]) => a);
}

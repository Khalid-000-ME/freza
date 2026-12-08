export type FarePoint = { t: number; price: number };
export function routeKey(q: { origin: string; destination: string; departureDate: string; cabin: string }): string;
export function recordFare(route: string, t: number, price: number): void;
export function historyFor(route: string): FarePoint[];
export function histories(): { route: string; points: FarePoint[]; prices: number[] }[];

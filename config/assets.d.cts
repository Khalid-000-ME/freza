import type { Direction } from "../lib/pricing-core.cjs";

export type AssetSource = { kind: "attested"; adapter: "fare-v1" };

export type AssetConfig = {
  id: string;
  label: string;
  /** Short subtitle used in the UI. Plain language, no jargon. */
  blurb: string;
  class: "fare";
  /** Which way the user is exposed. A fare lock is hurt by a rise. */
  direction: Direction;
  source: AssetSource;
  /** Annualised vol, decimal. Hard-coded: there is no fare history to estimate it from. */
  sigma: number;
  cap: number;
  rungCount: number;
  tenorsDays: number[];
  /** A lock holds the fare for this many seats at most. */
  maxSeats: number;
  tier: "primary";
  /** Currency the fare is quoted and settled in. */
  priceCurrency: string;
  /** The pinned, reproducible fare query. */
  fareQuery: {
    origin: string;
    destination: string;
    departureDate: string;
    cabin: "ECONOMY" | "PREMIUM_ECONOMY" | "BUSINESS";
    pax: number;
    currency: string;
    selection: "cheapest";
  };
  enabled: boolean;
  note?: string;
  /** "rise": for travellers who have not booked. "drop": for those who have. */
  protects: "rise" | "drop";
  /** Folder of signed fare readings it settles from; shared by both sides of a route. */
  feed: string;
};

export const ASSETS: AssetConfig[];
export const ENABLED_ASSETS: AssetConfig[];
export function getAsset(id: string): AssetConfig | undefined;
export function requireAsset(id: string): AssetConfig;
export function feedOf(asset: AssetConfig): string;
export const FARE_EXPIRY_UTC_HOUR: number;
export function fareExpiryTs(fromTs: number, tenorDays: number): number;

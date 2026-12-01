import type { Direction } from "../lib/pricing-core.cjs";

export type AssetSource =
  | { kind: "pyth"; feedId: string; symbol: string }
  | { kind: "coingecko"; coinId?: string; fiat?: string; symbol: string }
  | { kind: "attested"; adapter: "fare-v1" };

export type AssetConfig = {
  id: string;
  label: string;
  /** Short subtitle used in the UI. Plain language, no jargon. */
  blurb: string;
  class: "fare" | "fx" | "crypto" | "equity";
  /** Which way the user is exposed. "up" = hurt by a rise, "down" = hurt by a fall. */
  direction: Direction;
  source: AssetSource;
  /** Annualised vol, decimal. Phase 1: hard-coded. See §5.7 and docs/VERIFIED.md. */
  sigma: number;
  cap: number;
  rungCount: number;
  tenorsDays: number[];
  minNotional: number;
  maxNotional: number;
  tier: "primary" | "secondary";
  /** Quote/settlement currency of the observed price. */
  priceCurrency: string;
  /** For FX: the currency the family receives. Drives the "delivered amount" copy. */
  deliveredCurrency?: string;
  /** For fares: the pinned, reproducible query (§7.2). */
  fareQuery?: {
    origin: string;
    destination: string;
    departureDate: string;
    cabin: "ECONOMY" | "PREMIUM_ECONOMY" | "BUSINESS";
    pax: number;
    currency: string;
    selection: "cheapest";
  };
  /** Set false to keep a documented row that we deliberately do not ship. */
  enabled: boolean;
  /** Why a row is disabled, or any honesty note the UI should carry. */
  note?: string;
};

export const ASSETS: AssetConfig[];
export const ENABLED_ASSETS: AssetConfig[];
export function getAsset(id: string): AssetConfig | undefined;
export function requireAsset(id: string): AssetConfig;
export const DEMO_TENOR_SECS: number;

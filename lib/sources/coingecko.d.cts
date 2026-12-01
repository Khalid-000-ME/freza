export type CoinGeckoSourceConfig = {
  kind: "coingecko";
  /** CoinGecko coin id, for a crypto asset (e.g. "solana"). */
  coinId?: string;
  /** ISO code of the currency a USD buys, for an FX asset (e.g. "inr"). */
  fiat?: string;
};

export type RawObservation = {
  price: number;
  conf: number;
  publishTime: number;
  sourceKind: "api";
  label: string;
};

export function coingeckoSpot(source: CoinGeckoSourceConfig): Promise<RawObservation>;
export function coingeckoSettlement(
  source: CoinGeckoSourceConfig,
  atTs: number,
): Promise<RawObservation>;
export function cryptoSpot(coinId: string): Promise<RawObservation>;
export function fiatSpot(fiat: string): Promise<RawObservation>;

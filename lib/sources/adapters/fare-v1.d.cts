import type { AssetConfig } from "@/config/assets";

export type FareFetchResult = {
  price: number;
  currency: string;
  publishTime: number;
  raw: string;
  query: Record<string, string | number>;
  adapter: string;
};

export function pinnedQuery(asset: AssetConfig): Record<string, string | number>;
export function fetchFare(
  asset: AssetConfig,
  opts?: {
    kind?: "serpapi" | "manual";
    price?: number;
    screenshotSha256?: string;
    note?: string;
    observedAt?: string;
  },
): Promise<FareFetchResult>;

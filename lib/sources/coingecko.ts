import { requireAsset } from "@/config/assets";
import { coingeckoSettlement, coingeckoSpot } from "@/lib/sources/coingecko.cjs";
import type { Observation, PriceSource } from "./index";

/**
 * CoinGecko, as a PriceSource. See coingecko.cjs for the trust caveats: this
 * is a public API, not an oracle, and anything settled from it is
 * trusted-operator.
 */
export class CoinGeckoSource implements PriceSource {
  readonly kind = "api" as const;

  private config(assetId: string) {
    const src = requireAsset(assetId).source;
    if (src.kind !== "coingecko") {
      throw new Error(`${assetId} is not a CoinGecko asset (source: ${src.kind})`);
    }
    return src;
  }

  async getSpot(assetId: string): Promise<Observation> {
    return coingeckoSpot(this.config(assetId)) as Promise<Observation>;
  }

  async getSettlement(assetId: string, atTs: number): Promise<Observation> {
    return coingeckoSettlement(this.config(assetId), atTs) as Promise<Observation>;
  }
}

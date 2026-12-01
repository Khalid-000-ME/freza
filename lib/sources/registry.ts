import { CONFIG } from "@/config";
import { requireAsset } from "@/config/assets";
import { AttestedSource } from "./attested";
import { CoinGeckoSource } from "./coingecko";
import { PythSource } from "./pyth";
import { SimulatedSource } from "./simulated";
import type { PriceSource } from "./index";

let pyth: PythSource | null = null;
let coingecko: CoinGeckoSource | null = null;
let attested: AttestedSource | null = null;
let simulated: SimulatedSource | null = null;

/**
 * The protocol is the product; each underlying is a config row. Adding an asset
 * must never mean touching the pricing engine or the buy flow — only this map.
 */
export function sourceFor(assetId: string): PriceSource {
  const asset = requireAsset(assetId);
  if (CONFIG.allowSimulatedPrices) return (simulated ??= new SimulatedSource());
  if (asset.source.kind === "pyth") return (pyth ??= new PythSource());
  if (asset.source.kind === "coingecko") return (coingecko ??= new CoinGeckoSource());
  return (attested ??= new AttestedSource());
}

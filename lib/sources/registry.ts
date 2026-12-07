import { CONFIG } from "@/config";
import { requireAsset } from "@/config/assets";
import { AttestedSource } from "./attested";
import { SimulatedSource } from "./simulated";
import type { PriceSource } from "./index";

let attested: AttestedSource | null = null;
let simulated: SimulatedSource | null = null;

/**
 * Every route settles from an attested fare. Adding a second fare source is
 * the step to production: it lands here, as another PriceSource, and the
 * keeper takes the median.
 */
export function sourceFor(assetId: string): PriceSource {
  requireAsset(assetId);
  if (CONFIG.allowSimulatedPrices) return (simulated ??= new SimulatedSource());
  return (attested ??= new AttestedSource());
}

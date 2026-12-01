import { CONFIG } from "@/config";
import { requireAsset } from "@/config/assets";
import type { Observation, PriceSource } from "./index";

/**
 * SimulatedSource — for offline UI work ONLY.
 *
 * It is gated behind ALLOW_SIMULATED_PRICES=1, every observation it returns is
 * stamped sourceKind "simulated", and the UI renders that as a loud red
 * "SIMULATED PRICE" badge. We do not ship mock data dressed as live data
 * (PRD §7.3).
 */
const ANCHORS: Record<string, number> = {
  "fare-del-dxb-eco": 96,
  "fare-del-bom-eco": 42,
  "fare-bom-lhr-eco": 510,
  usdtry: 42.8,
  usdinr: 88.0,
  sol: 150,
  spy: 620,
};

export class SimulatedSource implements PriceSource {
  readonly kind = "simulated" as const;

  constructor(private readonly seed = 1) {
    if (!CONFIG.allowSimulatedPrices) {
      throw new Error("SimulatedSource requires ALLOW_SIMULATED_PRICES=1");
    }
  }

  private priceAt(assetId: string, ts: number): number {
    const base = ANCHORS[assetId];
    if (base === undefined) throw new Error(`No simulated anchor for ${assetId}`);
    const asset = requireAsset(assetId);
    // Deterministic, smooth, bounded wiggle. Not a random walk: reproducible.
    const phase = (ts / 3600 + this.seed) % (Math.PI * 2);
    return base * (1 + 0.004 * asset.sigma * Math.sin(phase) * 10);
  }

  async getSpot(assetId: string): Promise<Observation> {
    const now = Math.floor(Date.now() / 1000);
    return {
      price: this.priceAt(assetId, now),
      conf: this.priceAt(assetId, now) * 0.0005,
      publishTime: now,
      sourceKind: "simulated",
      label: "SIMULATED — not a real price",
    };
  }

  async getSettlement(assetId: string, atTs: number): Promise<Observation> {
    return {
      price: this.priceAt(assetId, atTs),
      conf: this.priceAt(assetId, atTs) * 0.0005,
      publishTime: atTs,
      sourceKind: "simulated",
      label: "SIMULATED — not a real price",
    };
  }
}

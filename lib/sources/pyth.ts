import { CONFIG } from "@/config";
import { requireAsset } from "@/config/assets";
import type { Observation, PriceSource } from "./index";

/**
 * PythSource — reads Hermes v2.
 *
 * VERIFIED 2026-11-30: hermes.pyth.network metadata (`/v2/price_feeds`) is open,
 * but the price-read endpoints (`/v2/updates/price/*`, `/api/latest_price_feeds`,
 * benchmarks) return HTTP 401 "unauthorized" without an API key. Set
 * PYTH_HERMES_API_KEY. See docs/VERIFIED.md.
 */
type HermesParsed = {
  id: string;
  price: { price: string; conf: string; expo: number; publish_time: number };
};

function scale(p: { price: string; conf: string; expo: number }): { price: number; conf: number } {
  const f = Math.pow(10, p.expo);
  return { price: Number(p.price) * f, conf: Number(p.conf) * f };
}

async function hermes(path: string, params: Array<[string, string]>): Promise<unknown> {
  const url = new URL(path, CONFIG.pyth.hermesUrl);
  for (const [k, v] of params) url.searchParams.append(k, v);
  const headers: Record<string, string> = { accept: "application/json" };
  if (CONFIG.pyth.apiKey) headers.authorization = `Bearer ${CONFIG.pyth.apiKey}`;

  const res = await fetch(url, { headers, cache: "no-store" });
  if (res.status === 401) {
    throw new Error(
      "Pyth Hermes returned 401. Price reads now require PYTH_HERMES_API_KEY " +
        "(see docs/VERIFIED.md). Refusing to substitute an unlabelled price.",
    );
  }
  if (!res.ok) throw new Error(`Pyth Hermes ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

export class PythSource implements PriceSource {
  readonly kind = "pyth" as const;

  private feedId(assetId: string): string {
    const asset = requireAsset(assetId);
    if (asset.source.kind !== "pyth") {
      throw new Error(`${assetId} is not a Pyth asset (source: ${asset.source.kind})`);
    }
    if (!asset.source.feedId) throw new Error(`${assetId} has no Pyth feed id configured`);
    return asset.source.feedId;
  }

  private symbol(assetId: string): string {
    const src = requireAsset(assetId).source;
    return src.kind === "pyth" ? src.symbol : "pyth";
  }

  async getSpot(assetId: string): Promise<Observation> {
    const id = this.feedId(assetId);
    const json = (await hermes("/v2/updates/price/latest", [
      ["ids[]", id],
      ["parsed", "true"],
      ["encoding", "hex"],
    ])) as { parsed: HermesParsed[] };

    const p = json.parsed?.find((x) => x.id.toLowerCase() === id.toLowerCase()) ?? json.parsed?.[0];
    if (!p) throw new Error(`Pyth returned no parsed price for ${assetId}`);
    const { price, conf } = scale(p.price);
    return {
      price,
      conf,
      publishTime: p.price.publish_time,
      sourceKind: "pyth",
      label: this.symbol(assetId),
    };
  }

  /** Pyth Benchmarks: the published price at a specific second. */
  async getSettlement(assetId: string, atTs: number): Promise<Observation> {
    const id = this.feedId(assetId);
    const json = (await hermes(`/v2/updates/price/${Math.floor(atTs)}`, [
      ["ids[]", id],
      ["parsed", "true"],
      ["encoding", "hex"],
    ])) as { parsed: HermesParsed[] };

    const p = json.parsed?.[0];
    if (!p) throw new Error(`Pyth returned no settlement price for ${assetId} at ${atTs}`);
    const { price, conf } = scale(p.price);
    return {
      price,
      conf,
      publishTime: p.price.publish_time,
      sourceKind: "pyth",
      label: `${this.symbol(assetId)} @ benchmark`,
    };
  }
}

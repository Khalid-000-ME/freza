import { NextResponse } from "next/server";
import { requireAsset } from "@/config/assets";
import { loadProducts, productStatusNow } from "@/lib/products";
import { checkObservation } from "@/lib/sources";
import { sourceFor } from "@/lib/sources/registry";

export const dynamic = "force-dynamic";

/**
 * Everything /positions needs to reconstruct locks from on-chain balances:
 * the rungs (with their YES mints) and one live price per asset.
 *
 * We store no per-user records. A position IS the YES tokens in your wallet.
 */
export async function GET() {
  const products = await loadProducts();
  const now = Math.floor(Date.now() / 1000);

  const prices: Record<string, { price: number | null; error?: string }> = {};
  for (const assetId of new Set(products.map((p) => p.assetId))) {
    try {
      const obs = await sourceFor(assetId).getSpot(assetId);
      const guard = checkObservation(obs);
      prices[assetId] = guard.ok
        ? { price: obs.price }
        : { price: null, error: guard.reason };
    } catch (e) {
      prices[assetId] = { price: null, error: e instanceof Error ? e.message : String(e) };
    }
  }

  return NextResponse.json({
    prices,
    products: products.map((p) => {
      const asset = requireAsset(p.assetId);
      return {
        id: p.id,
        assetId: p.assetId,
        label: p.label,
        class: p.class,
        direction: p.direction,
        priceCurrency: p.priceCurrency,
        deliveredCurrency: asset.deliveredCurrency,
        expiryTs: p.expiryTs,
        spotAtCreation: p.spotAtCreation,
        cap: p.cap,
        rungCount: p.rungCount,
        status: productStatusNow(p, now),
        sourceKind: p.sourceKind,
        settlementPrice: p.settlement?.price,
        rungs: p.rungs.map((r) => ({
          index: r.index,
          strike: r.strike,
          market: r.market,
          yesMint: r.yesMint,
        })),
      };
    }),
  });
}

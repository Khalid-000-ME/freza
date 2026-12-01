import { NextResponse } from "next/server";
import { ASSETS, ENABLED_ASSETS } from "@/config/assets";
import { loadProducts, productStatusNow } from "@/lib/products";

export const dynamic = "force-dynamic";

/** Everything the landing page and the lock pages need, with no chain reads. */
export async function GET() {
  const products = await loadProducts();
  const now = Math.floor(Date.now() / 1000);

  return NextResponse.json({
    cluster: "devnet",
    assets: ENABLED_ASSETS.map((a) => ({
      id: a.id,
      label: a.label,
      blurb: a.blurb,
      class: a.class,
      direction: a.direction,
      tier: a.tier,
      sourceKind: a.source.kind,
      sigma: a.sigma,
      cap: a.cap,
      rungCount: a.rungCount,
      tenorsDays: a.tenorsDays,
      minNotional: a.minNotional,
      maxNotional: a.maxNotional,
      priceCurrency: a.priceCurrency,
      deliveredCurrency: a.deliveredCurrency,
      note: a.note,
      products: products
        .filter((p) => p.assetId === a.id)
        .map((p) => ({
          id: p.id,
          tenorDays: p.tenorDays,
          expiryTs: p.expiryTs,
          spotAtCreation: p.spotAtCreation,
          status: productStatusNow(p, now),
          rungCount: p.rungs.length,
          sourceKind: p.sourceKind,
        })),
    })),
    /** Rows we deliberately do not ship, and why. Rendered on /how-it-works. */
    excluded: ASSETS.filter((a) => !a.enabled).map((a) => ({
      id: a.id,
      label: a.label,
      note: a.note,
    })),
  });
}

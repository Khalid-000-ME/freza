import { NextResponse } from "next/server";
import { getAsset } from "@/config/assets";
import { checkObservation } from "@/lib/sources";
import { sourceFor } from "@/lib/sources/registry";

export const dynamic = "force-dynamic";

/** GET /api/price?assetId=usdinr */
export async function GET(req: Request) {
  const assetId = new URL(req.url).searchParams.get("assetId");
  if (!assetId) return NextResponse.json({ error: "assetId is required" }, { status: 400 });

  const asset = getAsset(assetId);
  if (!asset || !asset.enabled) {
    return NextResponse.json({ error: `Unknown or disabled asset: ${assetId}` }, { status: 404 });
  }

  try {
    const obs = await sourceFor(assetId).getSpot(assetId);
    const guard = checkObservation(obs);
    return NextResponse.json({
      assetId,
      price: obs.price,
      conf: obs.conf,
      publishTime: obs.publishTime,
      sourceKind: obs.sourceKind,
      sourceLabel: obs.label,
      currency: asset.priceCurrency,
      deliveredCurrency: asset.deliveredCurrency,
      evidence: obs.evidence,
      usable: guard.ok,
      rejectedReason: guard.ok ? undefined : guard.reason,
    });
  } catch (e) {
    // We would rather show an honest error than an invented price.
    return NextResponse.json(
      { assetId, error: e instanceof Error ? e.message : String(e) },
      { status: 502 },
    );
  }
}

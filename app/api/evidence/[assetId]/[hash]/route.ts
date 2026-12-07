import { promises as fs } from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { feedOf, getAsset } from "@/config/assets";
import { validateAttestation } from "@/lib/sources/attested";

export const dynamic = "force-dynamic";

/**
 * Serve the archived attestation behind an evidence hash, re-validated on the
 * way out. Anyone can check our work: the raw upstream payload is in here, and
 * its sha256 must equal the hash in the URL.
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ assetId: string; hash: string }> },
) {
  const { assetId, hash } = await params;
  const asset = getAsset(assetId);
  if (!asset) {
    return NextResponse.json({ error: `Unknown asset: ${assetId}` }, { status: 404 });
  }
  if (!/^[0-9a-f]{64}$/.test(hash)) {
    return NextResponse.json({ error: "hash must be 64 hex characters" }, { status: 400 });
  }

  const dir = path.join(process.cwd(), "data", "attestations", feedOf(asset));
  let files: string[];
  try {
    files = (await fs.readdir(dir)).filter((f) => f.endsWith(".json"));
  } catch {
    return NextResponse.json({ error: `No attestations archived for ${assetId}` }, { status: 404 });
  }

  for (const f of files) {
    const json = JSON.parse(await fs.readFile(path.join(dir, f), "utf8"));
    if (json.evidence !== hash) continue;
    const v = validateAttestation(json);
    return NextResponse.json({
      ...json,
      verification: v.ok
        ? { ok: true, note: "The raw result matches the fingerprint in this record." }
        : { ok: false, reason: v.reason },
      disclosure:
        "Trusted-operator observation. We sign fare prints ourselves because no public " +
        "oracle covers one route on one date. Productionising this needs a multi-source " +
        "median and a dispute window.",
    });
  }

  return NextResponse.json({ error: `No attestation with evidence ${hash}` }, { status: 404 });
}

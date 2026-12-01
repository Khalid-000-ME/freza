import { promises as fs } from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { loadProducts } from "@/lib/products";

export const dynamic = "force-dynamic";

/**
 * Traction, with team wallets separated. We never present our own test volume
 * as organic; keeper/index-traction.cjs writes data/stats.json.
 */
export async function GET() {
  const products = await loadProducts();
  let indexed: Record<string, unknown> = {};
  try {
    indexed = JSON.parse(await fs.readFile(path.join(process.cwd(), "data", "stats.json"), "utf8"));
  } catch {
    indexed = { updatedTs: 0, note: "keeper/index-traction.cjs has not run yet" };
  }

  let resolutionLogEntries = 0;
  try {
    const log = JSON.parse(
      await fs.readFile(path.join(process.cwd(), "data", "resolution-log.json"), "utf8"),
    );
    resolutionLogEntries = (log.entries ?? []).length;
  } catch {
    resolutionLogEntries = 0;
  }

  return NextResponse.json({
    cluster: "devnet",
    disclaimer:
      "Devnet, play money. These numbers prove the mechanics work, not that the economics do.",
    productsLive: products.filter((p) => p.status === "open").length,
    productsResolved: products.filter((p) => p.status === "resolved").length,
    marketsCreated: products.reduce((n, p) => n + p.rungs.length, 0),
    resolutionLogEntries,
    ...indexed,
  });
}

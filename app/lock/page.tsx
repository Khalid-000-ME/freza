import Link from "next/link";
import { ArrowRight, Plane } from "lucide-react";
import { ENABLED_ASSETS } from "@/config/assets";
import { loadProducts, onSale } from "@/lib/products";
import { pct, usd } from "@/lib/format";
import { buildLadder } from "@/lib/pricing";

export const dynamic = "force-dynamic";
export const metadata = { title: "Freeze a fare" };

/** Step one: pick a route. Seats and the price to hold them come next. */
export default async function LockIndex() {
  const products = await loadProducts();
  const now = Math.floor(Date.now() / 1000);

  const rows = ENABLED_ASSETS.map((asset) => {
    const open = products
      .filter((p) => p.assetId === asset.id && onSale(p, now))
      .sort((a, b) => a.expiryTs - b.expiryTs);
    const target = open[0];

    /* The fee to hold one seat, from the same engine that prices the lock. */
    const fee = target
      ? buildLadder({
          spot: target.spotAtCreation,
          sigma: target.sigma,
          days: Math.max((target.expiryTs - now) / 86400, 0),
          notional: target.spotAtCreation,
          cap: target.cap,
          rungCount: target.rungCount,
          direction: target.direction,
        })
      : null;

    return { asset, target, fee };
  });

  return (
    <main className="shell pt-28">
      <h1 className="font-display text-2xl font-medium">Which flight?</h1>

      <div className="mt-8 space-y-3">
        {rows.map(({ asset, target, fee }) => {
          const inner = (
            <div className="flex items-start gap-4">
              <Plane className="mt-0.5 h-5 w-5 shrink-0 text-freza" />
              <div className="min-w-0">
                <h2 className="font-display text-lg font-medium">
                  {asset.label}
                  {asset.protects === "drop" ? <span className="text-dim"> · drop protection</span> : null}
                </h2>
                <p className="mt-1 text-sm text-dim">
                  {asset.blurb} · departs {asset.fareQuery.departureDate}
                </p>
              </div>
              <div className="ml-auto shrink-0 text-right">
                {target && fee ? (
                  <>
                    <p className="font-mono text-lg">{usd(target.spotAtCreation)}</p>
                    <p className="label">
                      {asset.protects === "drop" ? "protect" : "hold"} for {usd(fee.quotedPremium)} · {pct(fee.pctOfNotional)}
                    </p>
                  </>
                ) : (
                  <p className="text-xs text-faint">not open yet</p>
                )}
              </div>
            </div>
          );

          return target ? (
            <Link
              key={asset.id}
              href={`/lock/${target.id}`}
              className="card block transition-colors hover:border-edge-strong"
            >
              {inner}
            </Link>
          ) : (
            <div key={asset.id} className="card opacity-60">
              {inner}
            </div>
          );
        })}
      </div>

      {rows.every((r) => !r.target) ? (
        <p className="mt-10 text-sm text-warn">
          No route is open yet. The operator attests today&apos;s fare, then opens a lock with{" "}
          <code className="font-mono">npm run create-products -- --asset &lt;route&gt;</code>.
        </p>
      ) : null}
    </main>
  );
}

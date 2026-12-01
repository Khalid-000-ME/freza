import Link from "next/link";
import { ArrowRight, Plane, Send, TrendingUp } from "lucide-react";
import { ENABLED_ASSETS } from "@/config/assets";
import { loadProducts, productStatusNow } from "@/lib/products";
import { pct } from "@/lib/format";
import { buildLadder } from "@/lib/pricing";

export const dynamic = "force-dynamic";
export const metadata = { title: "Freeze a price" };

const ICONS = {
  fare: Plane,
  fx: Send,
  crypto: TrendingUp,
  equity: TrendingUp,
} as const;

/**
 * Step one of the flow: pick what to freeze. The amount, the term and the
 * quote each get their own step on the next screen, so no single page carries
 * every control at once.
 */
export default async function LockIndex() {
  const products = await loadProducts();
  const now = Math.floor(Date.now() / 1000);

  const rows = ENABLED_ASSETS.map((asset) => {
    const open = products
      .filter((p) => p.assetId === asset.id && productStatusNow(p, now) === "open")
      .sort((a, b) => a.tenorDays - b.tenorDays);

    /** Indicative premium at the shortest open term, from the real engine. */
    const shortest = open[0];
    const indicative = shortest
      ? buildLadder({
          spot: shortest.spotAtCreation,
          sigma: shortest.sigma,
          days: shortest.tenorDays,
          notional: Math.max(asset.minNotional, 100),
          cap: shortest.cap,
          rungCount: shortest.rungCount,
          direction: shortest.direction,
        }).pctOfNotional
      : null;

    return { asset, open, indicative };
  });

  const primary = rows.filter((r) => r.asset.tier === "primary");
  const secondary = rows.filter((r) => r.asset.tier === "secondary");

  return (
    <main className="shell pt-28">
      <h1 className="font-display text-2xl font-semibold">What do you want to freeze?</h1>

      <div className="mt-8 space-y-3">
        {primary.map(({ asset, open, indicative }) => {
          const Icon = ICONS[asset.class];
          const target = open[0];
          const content = (
            <>
              <div className="flex items-start gap-4">
                <Icon className="mt-0.5 h-5 w-5 shrink-0 text-freza" />
                <div className="min-w-0">
                  <h2 className="font-display text-lg font-semibold">{asset.label}</h2>
                  <p className="mt-1 text-sm text-dim">{asset.blurb}</p>
                </div>
                <div className="ml-auto shrink-0 text-right">
                  {indicative !== null ? (
                    <>
                      <p className="font-mono text-lg">{pct(indicative)}</p>
                      <p className="label">from</p>
                    </>
                  ) : (
                    <p className="text-xs text-faint">no term open</p>
                  )}
                </div>
              </div>
            </>
          );

          return target ? (
            <Link
              key={asset.id}
              href={`/lock/${target.id}`}
              className="card block transition-colors hover:border-edge-strong"
            >
              {content}
            </Link>
          ) : (
            <div key={asset.id} className="card opacity-60">
              {content}
            </div>
          );
        })}
      </div>

      {secondary.length > 0 ? (
        <>
          <h2 className="label mt-14">Also freezable</h2>
          <div className="mt-4 space-y-3">
            {secondary.map(({ asset, open, indicative }) => {
              const target = open[0];
              const Icon = ICONS[asset.class];
              const inner = (
                <div className="flex items-center gap-4">
                  <Icon className="h-4 w-4 shrink-0 text-dim" />
                  <span className="text-sm">{asset.label}</span>
                  <span className="ml-auto font-mono text-xs text-dim">
                    {indicative !== null ? pct(indicative) : "—"}
                  </span>
                  {target ? <ArrowRight className="h-3.5 w-3.5 text-faint" /> : null}
                </div>
              );
              return target ? (
                <Link
                  key={asset.id}
                  href={`/lock/${target.id}`}
                  className="card block py-3.5 transition-colors hover:border-edge-strong"
                >
                  {inner}
                </Link>
              ) : (
                <div key={asset.id} className="card py-3.5 opacity-60">
                  {inner}
                </div>
              );
            })}
          </div>
        </>
      ) : null}

      {products.length === 0 ? (
        <p className="mt-10 text-sm text-warn">
          No terms are open yet. The keeper creates ladders with{" "}
          <code className="font-mono">npm run create-products</code>.
        </p>
      ) : null}
    </main>
  );
}

import Link from "next/link";
import { ArrowUpRight, TrendingDown, TrendingUp } from "lucide-react";
import { ENABLED_ASSETS } from "@/config/assets";
import { PageHeader } from "@/components/PageHeader";
import { loadProducts, onSale } from "@/lib/products";
import { pct, usd } from "@/lib/format";
import { buildLadder } from "@/lib/pricing";

export const dynamic = "force-dynamic";
export const metadata = { title: "Freeze a fare" };

const SIDES = [
  { protects: "rise", icon: TrendingUp, title: "Haven't booked yet", lead: "Freeze the fare. Paid as it rises, up to 25%.", verb: "Freeze" },
  { protects: "drop", icon: TrendingDown, title: "Already booked", lead: "Protect what you paid. Paid as it falls, down to 25%.", verb: "Protect" },
] as const;

/** Step one: pick a route and a side. Seats and the price to hold them come next. */
export default async function LockIndex() {
  const products = await loadProducts();
  const now = Math.floor(Date.now() / 1000);

  const rows = ENABLED_ASSETS.map((asset) => {
    const target = products
      .filter((p) => p.assetId === asset.id && onSale(p, now))
      .sort((a, b) => a.expiryTs - b.expiryTs)[0];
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
      <PageHeader
        eyebrow="Open routes"
        title="Which flight?"
        lead="Every route has two sides. Pick the one that matches where you are with your booking."
      />

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        {SIDES.map((side) => {
          const Icon = side.icon;
          const list = rows.filter((r) => r.asset.protects === side.protects);
          return (
            <section key={side.protects} className="rounded-[28px] bg-surface-2 p-3 sm:p-4">
              <div className="flex items-center gap-3 px-3 pb-4 pt-2">
                <span className="icon-btn bg-surface text-freza">
                  <Icon className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="font-display text-lg font-semibold">{side.title}</h2>
                  <p className="text-sm text-dim">{side.lead}</p>
                </div>
              </div>
              <ul className="space-y-2">
                {list.map(({ asset, target, fee }) => {
                  const parts = asset.label.split(",")[0].split(" → ");
                  const body = (
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
                      <div className="min-w-0 flex-1 basis-48">
                        <p className="flex items-center gap-2 font-display text-lg font-semibold">
                          {parts[0]} <span className="text-faint">→</span> {parts[1]}
                        </p>
                        <p className="text-xs text-dim">
                          {asset.fareQuery.origin}–{asset.fareQuery.destination} · departs {asset.fareQuery.departureDate}
                        </p>
                      </div>
                      {target && fee ? (
                        <div className="sm:text-right">
                          <p className="stat text-xl">{usd(target.spotAtCreation, 0)}</p>
                          <p className="text-xs text-dim">
                            {side.verb} {usd(fee.quotedPremium)} · {pct(fee.pctOfNotional, 1)}
                          </p>
                        </div>
                      ) : (
                        <span className="chip text-faint">Opening soon</span>
                      )}
                      {target ? <ArrowUpRight className="ml-auto h-5 w-5 shrink-0 text-faint transition-colors group-hover:text-freza" /> : null}
                    </div>
                  );
                  return (
                    <li key={asset.id}>
                      {target ? (
                        <Link href={`/lock/${target.id}`} className="card group block p-5 transition-shadow hover:shadow-md">
                          {body}
                        </Link>
                      ) : (
                        <div className="card p-5 opacity-60">{body}</div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>

      {rows.every((r) => !r.target) ? (
        <p className="mt-10 text-sm text-warn">
          No route is open yet. The operator records today&apos;s fare, then opens a route with{" "}
          <code className="font-mono">npm run create-products -- --asset &lt;route&gt;</code>.
        </p>
      ) : null}
    </main>
  );
}

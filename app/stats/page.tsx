"use client";

import { useQuery } from "@tanstack/react-query";

type Stats = {
  cluster: string;
  disclaimer: string;
  productsLive: number;
  productsResolved: number;
  marketsCreated: number;
  resolutionLogEntries: number;
  updatedTs?: number;
  rungsResolved?: number;
  locksSold?: number;
  wallets?: { team: number; outside: number };
  teamWallets?: string[];
  holdersByProduct?: Array<{
    productId: string;
    rung: number;
    owner: string;
    yesTokens: number;
    impliedNotional: number;
    team: boolean;
  }>;
  note?: string;
};

function Tile({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="card">
      <p className="label">{label}</p>
      <p className="mt-1 font-mono text-xl">{value}</p>
      {hint ? <p className="mt-1 text-xs text-faint">{hint}</p> : null}
    </div>
  );
}

export default function StatsPage() {
  const { data, isLoading } = useQuery<Stats>({
    queryKey: ["stats"],
    queryFn: async () => (await fetch("/api/stats")).json(),
    refetchInterval: 30_000,
  });

  const outsideHolders = (data?.holdersByProduct ?? []).filter((h) => !h.team);
  const teamHolders = (data?.holdersByProduct ?? []).filter((h) => h.team);

  return (
    <main className="shell space-y-6 pt-28">
      <div>
        <h1 className="font-display text-2xl font-semibold">Traction</h1>
        <p className="mt-1 text-sm text-dim">
          Our own wallets are listed and subtracted, so every number here is somebody else&apos;s.
        </p>
      </div>

      {isLoading ? <p className="text-sm text-dim">Loading…</p> : null}

      {data ? (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Tile
              label="Outside wallets"
              value={data.wallets?.outside ?? 0}
              hint="wallets that are not ours"
            />
            <Tile label="Team wallets" value={data.wallets?.team ?? 0} hint="ours, excluded above" />
            <Tile label="Markets created" value={data.marketsCreated} hint="one per ladder step" />
            <Tile label="Steps resolved" value={data.rungsResolved ?? data.resolutionLogEntries} />
            <Tile label="Locks live" value={data.productsLive} />
            <Tile label="Products settled" value={data.productsResolved} />
          </div>

          {data.note ? (
            <p className="text-xs text-warn">
              {data.note} — run <code>npm run index-traction</code>.
            </p>
          ) : null}

          <section className="card text-sm">
            <h2 className="font-display font-semibold">Who holds cover right now</h2>
            {outsideHolders.length === 0 && teamHolders.length === 0 ? (
              <p className="mt-2 text-dim">Nobody yet.</p>
            ) : (
              <div className="mt-2 overflow-x-auto">
                <table className="num w-full text-xs">
                  <thead className="text-dim">
                    <tr>
                      <th>Wallet</th>
                      <th>Product</th>
                      <th>Step</th>
                      <th>Cover</th>
                      <th>Whose</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...outsideHolders, ...teamHolders].map((h, i) => (
                      <tr key={i} className="border-t border-edge">
                        <td className="font-mono">
                          {h.owner.slice(0, 6)}…{h.owner.slice(-4)}
                        </td>
                        <td>{h.productId}</td>
                        <td>{h.rung + 1}</td>
                        <td>${Math.round(h.impliedNotional)}</td>
                        <td className={h.team ? "text-warn" : "text-up"}>
                          {h.team ? "team" : "outside"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <p className="text-xs text-faint">{data.disclaimer}</p>
          {data.teamWallets?.length ? (
            <p className="text-xs text-faint">
              Team wallets: {data.teamWallets.map((w) => `${w.slice(0, 6)}…`).join(", ")} (full list
              in <code>data/team-wallets.json</code>)
            </p>
          ) : null}
        </>
      ) : null}
    </main>
  );
}

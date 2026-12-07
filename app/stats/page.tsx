"use client";

import { useQuery } from "@tanstack/react-query";
import { PageHeader } from "@/components/PageHeader";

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

function Tile({ label, value, hint, big = false }: { label: string; value: string | number; hint?: string; big?: boolean }) {
  return (
    <div className={big ? "card p-7" : "rounded-[20px] bg-surface-2 p-5"}>
      <p className="label">{label}</p>
      <p className={`stat mt-2 ${big ? "text-5xl text-text" : "text-3xl"}`}>{value}</p>
      {hint ? <p className="mt-2 text-xs text-dim">{hint}</p> : null}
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
    <main className="shell space-y-6 pb-28 pt-28">
      <PageHeader
        eyebrow="Proof, on chain"
        title="Traction"
        lead="Our own wallets are listed and subtracted, so every number here is somebody else's."
      />

      {isLoading ? <p className="text-sm text-dim">Loading…</p> : null}

      {data ? (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <Tile big label="Outside wallets" value={data.wallets?.outside ?? 0} hint="wallets that are not ours" />
            <Tile big label="Markets created" value={data.marketsCreated} hint="one per ladder step" />
            <Tile big label="Locks live" value={data.productsLive} hint="routes on sale now" />
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Tile label="Team wallets" value={data.wallets?.team ?? 0} hint="ours, excluded above" />
            <Tile label="Steps resolved" value={data.rungsResolved ?? data.resolutionLogEntries} />
            <Tile label="Products settled" value={data.productsResolved} />
          </div>

          {data.note ? (
            <p className="text-xs text-warn">
              {data.note} — run <code>npm run index-traction</code>.
            </p>
          ) : null}

          <section className="card text-sm">
            <h2 className="font-display text-lg font-medium">Who holds cover right now</h2>
            {outsideHolders.length === 0 && teamHolders.length === 0 ? (
              <p className="mt-2 text-dim">Nobody yet.</p>
            ) : (
              <div className="mt-2 overflow-x-auto">
                <table className="num w-full text-left text-sm">
                  <thead className="label">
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
                      <tr key={i} className="border-t border-edge [&>td]:py-2.5">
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

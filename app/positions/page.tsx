"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { PublicKey } from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { PageHeader } from "@/components/PageHeader";
import { usd } from "@/lib/format";
import { BoardingPass } from "@/components/BookFlight";
import { useTickets } from "@/lib/tickets";
import { PositionCard, type HeldPosition } from "@/components/PositionCard";
import { useBurnerWallet } from "@/lib/useBurnerWallet";

type PositionsData = {
  prices: Record<string, { price: number | null; error?: string }>;
  products: HeldPosition["product"][];
};

export default function PositionsPage() {
  const burner = useBurnerWallet({ storageKey: "freza-burner" });
  const tickets = useTickets(burner.publicKey?.toBase58() ?? null);

  const data = useQuery<PositionsData>({
    queryKey: ["positions-data"],
    queryFn: async () => (await fetch("/api/positions")).json(),
    refetchInterval: 20_000,
  });

  /**
   * §8.6 — positions are reconstructed, not stored: for each product, for each
   * rung, read the YES balance of this wallet.
   */
  const held = useQuery<HeldPosition[]>({
    queryKey: ["positions", burner.publicKey?.toBase58(), data.data?.products.length],
    enabled: Boolean(burner.publicKey && data.data),
    refetchInterval: 20_000,
    queryFn: async () => {
      const owner = burner.publicKey!;
      const out: HeldPosition[] = [];

      for (const product of data.data!.products) {
        const balances: number[] = [];
        for (const rung of product.rungs) {
          try {
            const ata = getAssociatedTokenAddressSync(new PublicKey(rung.yesMint), owner);
            const bal = await burner.connection.getTokenAccountBalance(ata);
            balances.push(Number(bal.value.uiAmount ?? 0));
          } catch {
            balances.push(0); // no token account => never bought this step
          }
        }
        if (balances.some((b) => b > 0)) {
          out.push({
            product,
            balances,
            livePrice: data.data!.prices[product.assetId]?.price ?? null,
          });
        }
      }
      return out;
    },
  });

  return (
    <main className="shell space-y-5 pb-28 pt-28">
      <PageHeader
        eyebrow="Your holds"
        title="My holds"
        lead="Read straight from the tokens in your wallet. We keep no record of you."
      />

      <Link href="/wallet" className="card flex flex-wrap items-center gap-x-6 gap-y-2 py-4 transition-colors hover:border-edge-strong">
        <span className="label">Wallet</span>
        <span className="font-code text-sm">{burner.publicKey ? `${burner.publicKey.toBase58().slice(0, 6)}…${burner.publicKey.toBase58().slice(-4)}` : "…"}</span>
        <span className="text-sm text-dim">{usd(burner.balances?.usdc ?? 0)} mUSDC</span>
        {burner.backedUp ? null : <span className="text-sm text-warn">Not backed up</span>}
        <span className="mono-link ml-auto">manage wallet ↗</span>
      </Link>

      {tickets.tickets.length > 0 ? (
        <section className="space-y-3">
          <h2 className="eyebrow">Your tickets</h2>
          <div className="grid gap-4 lg:grid-cols-2">
            {tickets.tickets.map((t) => (
              <BoardingPass key={t.id} t={t} />
            ))}
          </div>
        </section>
      ) : null}

      {held.isLoading ? <p className="text-sm text-dim">Reading your wallet…</p> : null}

      {held.data?.length === 0 ? (
        <div className="card flex flex-col items-center px-6 py-14 text-center">
          <div className="flex h-24 items-end gap-1.5" aria-hidden="true">
            {[1, 2, 3, 4, 5].map((i) => (
              <span key={i} className="w-4 rounded-t-md bg-text" style={{ height: `${i * 20}%`, opacity: 0.25 + i * 0.12 }} />
            ))}
          </div>
          <p className="mt-6 font-display text-xl font-medium">Nothing frozen yet</p>
          <p className="mt-1 max-w-[40ch] text-sm text-dim">
            Find a flight, freeze its fare for two weeks, and it shows up here with what it would pay right now.
          </p>
          <Link className="btn-primary mt-6" href="/#flights">
            Search fares
          </Link>
        </div>
      ) : null}

      {(held.data ?? []).map((p) => (
        <PositionCard
          key={p.product.id}
          position={p}
          burner={burner}
          onBooked={tickets.add}
          onChanged={() => {
            held.refetch();
            data.refetch();
          }}
        />
      ))}
    </main>
  );
}

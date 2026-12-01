"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { PublicKey } from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { BurnerBadge } from "@/components/BurnerBadge";
import { PositionCard, type HeldPosition } from "@/components/PositionCard";
import { useBurnerWallet } from "@/lib/useBurnerWallet";

type PositionsData = {
  prices: Record<string, { price: number | null; error?: string }>;
  products: HeldPosition["product"][];
};

export default function PositionsPage() {
  const burner = useBurnerWallet({ storageKey: "freza-burner" });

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
    <main className="shell space-y-5 pt-28">
      <div>
        <h1 className="font-display text-2xl font-semibold">My locks</h1>
        <p className="mt-1 text-sm text-dim">
          Read from the tokens in your wallet. We keep no record of you.
        </p>
      </div>

      <BurnerBadge burner={burner} />

      {held.isLoading ? <p className="text-sm text-dim">Reading your wallet…</p> : null}

      {held.data?.length === 0 ? (
        <div className="card text-sm text-dim">
          Nothing frozen yet.{" "}
          <Link className="text-freza hover:underline" href="/lock">
            Freeze a price
          </Link>
        </div>
      ) : null}

      {(held.data ?? []).map((p) => (
        <PositionCard
          key={p.product.id}
          position={p}
          burner={burner}
          onChanged={() => {
            held.refetch();
            data.refetch();
          }}
        />
      ))}
    </main>
  );
}

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { PublicKey } from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { PageHeader } from "@/components/PageHeader";
import { usd } from "@/lib/format";
import { useTickets } from "@/lib/tickets";
import { PositionCard, type HeldPosition } from "@/components/PositionCard";
import { useBurnerWallet } from "@/lib/useBurnerWallet";
import { settlementSide } from "@/lib/pricing";

type PositionsData = {
  prices: Record<string, { price: number | null; error?: string }>;
  products: HeldPosition["product"][];
};

export default function PositionsPage() {
  const burner = useBurnerWallet({ storageKey: "freza-burner" });
  const tickets = useTickets(burner.publicKey?.toBase58() ?? null);
  /* Only a booking whose freeze is still unpaid belongs to a hold. A paid-out
     booking handed its cover to the desk, so any hold you see now is a new one. */
  const ticketFor = (productId: string) => tickets.tickets.find((t) => t.productId === productId && !t.paidOut);
  const router = useRouter();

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

  const totalNow = (held.data ?? []).reduce((sum, p) => {
    const fare = p.product.settlementPrice ?? p.livePrice;
    if (fare === null || fare === undefined) return sum;
    return sum + p.product.rungs.reduce((s2, r, i) => (settlementSide(fare, r.strike, p.product.direction) === "yes" ? s2 + (p.balances[i] ?? 0) : s2), 0);
  }, 0);

  return (
    <main className="shell space-y-6 pb-28 pt-28">
      <PageHeader
        eyebrow="Your holds"
        title="My holds"
        lead="Read straight from the tokens in your wallet. We keep no record of you."
      />

      {/* At a glance: how many holds, what they would pay, what you have booked. */}
      <section className="grid gap-px overflow-hidden rounded-[28px] border border-edge bg-edge sm:grid-cols-4">
        {[
          ["Active holds", String(held.data?.length ?? 0), null],
          ["Would pay now", usd(totalNow), null],
          ["Tickets booked", String(tickets.tickets.length), tickets.tickets.length ? "/tickets" : null],
          [
            "Wallet",
            burner.publicKey ? `${burner.publicKey.toBase58().slice(0, 4)}…${burner.publicKey.toBase58().slice(-4)}` : "…",
            "/wallet",
          ],
        ].map(([k, v, href]) => {
          const body = (
            <>
              <p className="label">{k}</p>
              <p className="mt-3 text-2xl tabular-nums">{v}</p>
              {k === "Wallet" ? (
                <p className={`mt-1 text-xs ${burner.backedUp ? "text-faint" : "text-warn"}`}>
                  {usd(burner.balances?.usdc ?? 0)} mUSDC{burner.backedUp ? "" : " · not backed up"}
                </p>
              ) : null}
            </>
          );
          return href ? (
            <Link key={k} href={href} className="bg-surface px-6 py-6 transition-colors hover:bg-surface-2">
              {body}
            </Link>
          ) : (
            <div key={k} className="bg-surface px-6 py-6">
              {body}
            </div>
          );
        })}
      </section>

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

      {[...(held.data ?? [])]
        /* Holds still to book first, booked ones after. */
        .sort((a, b) => Number(!!ticketFor(a.product.id)) - Number(!!ticketFor(b.product.id)))
        .map((p) => (
        <PositionCard
          key={p.product.id}
          ticket={ticketFor(p.product.id)}
          onCollected={(id, payout) => tickets.update(id, { paidOut: true, holdValueAtBooking: payout })}
          position={p}
          burner={burner}
          onBooked={(t) => {
            tickets.add(t);
            router.push(`/tickets/${t.id}`);
          }}
          onChanged={() => {
            held.refetch();
            data.refetch();
          }}
        />
      ))}
    </main>
  );
}

"use client";

import { useState } from "react";
import { PublicKey } from "@solana/web3.js";
import { buildBuyGroups, simulateGroup } from "@/lib/buy.cjs";
import { PUBLIC_CONFIG } from "@/config/public";
import { usd } from "@/lib/format";
import { toRaw } from "@/lib/pricing";
import type { Quote } from "@/lib/quote";
import { useBurnerWallet } from "@/lib/useBurnerWallet";
import { BurnerBadge } from "./BurnerBadge";
import { TxProgress, type TxStep } from "./TxProgress";

/**
 * Buy: one swap per rung. A pm-AMM swap costs 567k-733k compute units, so one
 * rung fits per transaction and a ladder lands as a sequence with a visible
 * "1 of 5". The burner signs without a popup, so the user still taps once.
 *
 * We ALWAYS simulate first and surface the measured CU. A buy that would fail
 * on chain should never cost the user a signature.
 */
export function BuyPanel({ quote, onDone }: { quote: Quote; onDone?: () => void }) {
  const burner = useBurnerWallet({ storageKey: "freza-burner" });
  const [steps, setSteps] = useState<TxStep[]>([]);
  const [busy, setBusy] = useState(false);
  const [cu, setCu] = useState<number | null>(null);
  const [done, setDone] = useState(false);

  const insufficient =
    burner.balances !== null && burner.balances.usdc < quote.quotedPremium;

  async function buy() {
    if (!burner.client || !burner.publicKey) return;
    setBusy(true);
    setDone(false);
    try {
      const stale = quote.quoteValidUntil * 1000 < Date.now();
      if (stale) {
        setSteps([{ label: "Quote expired — re-pricing", status: "failed", error: "fetch a fresh quote" }]);
        onDone?.();
        return;
      }

      const rungs = quote.rungs.map((r) => ({
        index: r.index,
        market: r.market,
        yesMint: "",
        usdcIn: r.usdcIn,
        amountInRaw: toRaw(r.usdcIn),
        minOut: r.minOut,
      }));

      // The YES mint is derived from the market PDA by the client.
      for (const r of rungs) {
        r.yesMint = burner.client.yesMint(new PublicKey(r.market)).toBase58();
      }

      const { groups } = await buildBuyGroups(
        burner.client,
        burner.publicKey,
        rungs,
        PUBLIC_CONFIG.usdcMint,
      );

      setSteps(groups.map((g) => ({ label: `Lock steps ${g.label}`, status: "pending" as const })));

      for (let i = 0; i < groups.length; i++) {
        const g = groups[i];
        setSteps((s) => s.map((x, j) => (j === i ? { ...x, status: "sending" } : x)));

        const sim = await simulateGroup(burner.connection, burner.publicKey, g.instructions);
        if (sim.unitsConsumed) setCu(sim.unitsConsumed);
        if (sim.err) {
          setSteps((s) =>
            s.map((x, j) =>
              j === i
                ? { ...x, status: "failed", error: `simulation failed: ${JSON.stringify(sim.err)}` }
                : x,
            ),
          );
          return;
        }

        const sig = await burner.client.sendIxs(g.instructions);
        setSteps((s) => s.map((x, j) => (j === i ? { ...x, status: "done", signature: sig } : x)));
      }

      setDone(true);
      await burner.refresh();
      onDone?.();
    } catch (e) {
      setSteps((s) => [
        ...s,
        { label: "Buy failed", status: "failed", error: e instanceof Error ? e.message : String(e) },
      ]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-3 space-y-3">
      <button
        type="button"
        className="btn-primary w-full text-lg"
        disabled={busy || burner.status !== "ready" || insufficient}
        onClick={buy}
      >
        {busy
          ? "Freezing…"
          : insufficient
            ? `Need ${usd(quote.quotedPremium)} mUSDC`
            : `Freeze for ${usd(quote.quotedPremium)}`}
      </button>

      {done ? (
        <p className="text-sm text-emerald-300">
          Frozen. It is in <a className="underline" href="/positions">My holds</a>.
        </p>
      ) : null}

      <TxProgress steps={steps} />

      {cu !== null ? (
        <p className="text-xs text-slate-500">
          Measured compute units for this buy: {cu.toLocaleString("en-US")} (limit {PUBLIC_CONFIG.cuLimit.toLocaleString("en-US")}).
        </p>
      ) : null}

      <BurnerBadge burner={burner} />
    </div>
  );
}

"use client";

import { useState } from "react";
import { PublicKey } from "@solana/web3.js";
import { sizeAndSimulate } from "@/lib/buy.cjs";
import { PUBLIC_CONFIG } from "@/config/public";
import { usd } from "@/lib/format";
import type { Quote } from "@/lib/quote";
import { useBurnerWallet } from "@/lib/useBurnerWallet";
import { BurnerBadge } from "./BurnerBadge";
import { TxProgress, type TxStep } from "./TxProgress";
import { WalletBackup } from "./WalletBackup";

/**
 * Buy: one swap per rung. A pm-AMM swap costs 567k-733k compute units, so one
 * rung fits per transaction and a hold lands as a sequence with a visible
 * "1 of 5". Every rung is checked before any is sent, and the burner signs
 * without a popup, so the user still taps once.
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
      if (quote.quoteValidUntil * 1000 < Date.now()) {
        setSteps([{ label: "Quote expired — re-pricing", status: "failed", error: "fetch a fresh quote" }]);
        onDone?.();
        return;
      }

      /*
       * Check EVERY rung before sending ANY of them. Each is simulated with the
       * tightest slippage floor the chain will accept — tail rungs need a wider
       * one than the middle of the ladder — and if any rung cannot pass,
       * nothing is sent and nothing is paid. Sending as we went would leave a
       * half-built hold the user had paid for.
       */
      setSteps([{ label: "Checking every step of the hold", status: "sending" }]);
      const { groups, sized } = await sizeAndSimulate(
        burner.client,
        burner.connection,
        burner.publicKey,
        quote.rungs.map((r) => ({
          index: r.index,
          market: r.market,
          yesMint: burner.client!.yesMint(new PublicKey(r.market)).toBase58(),
          targetTokens: r.tokensToBuy,
        })),
        PUBLIC_CONFIG.usdcMint,
      );
      setCu(sized.reduce((n, x) => n + (x.unitsConsumed ?? 0), 0));

      setSteps(
        groups.map((g) => ({ label: `Step ${g.label}`, status: "pending" as const })),
      );

      for (let i = 0; i < groups.length; i++) {
        setSteps((s) => s.map((x, j) => (j === i ? { ...x, status: "sending" } : x)));
        try {
          const sig = await burner.client.sendIxs(groups[i].instructions);
          setSteps((s) => s.map((x, j) => (j === i ? { ...x, status: "done", signature: sig } : x)));
        } catch (e) {
          /* Every step passed simulation a moment ago, so this is rare — the
             price moved in between. Say exactly what landed. */
          setSteps((s) =>
            s.map((x, j) =>
              j === i
                ? {
                    ...x,
                    status: "failed",
                    error:
                      `${i} of ${groups.length} steps went through; this one did not ` +
                      `(${e instanceof Error ? e.message.slice(0, 80) : String(e)}). ` +
                      `My holds shows exactly what you hold.`,
                  }
                : x,
            ),
          );
          await burner.refresh();
          return;
        }
      }

      setDone(true);
      await burner.refresh();
      onDone?.();
    } catch (e) {
      /* Raised during the check: nothing was sent, nothing was paid. */
      setSteps([
        {
          label: "Not sent — nothing was paid",
          status: "failed",
          error: e instanceof Error ? e.message.slice(0, 160) : String(e),
        },
      ]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-3 space-y-3">
      {!burner.backedUp && burner.publicKey ? <WalletBackup burner={burner} /> : null}
      <button
        type="button"
        className="btn-primary w-full text-lg"
        disabled={busy || burner.status !== "ready" || insufficient || !burner.backedUp}
        onClick={buy}
      >
        {busy
          ? quote.direction === "down" ? "Protecting…" : "Freezing…"
          : !burner.backedUp
            ? "Save your wallet key to continue"
            : insufficient
            ? `Need ${usd(quote.quotedPremium)} mUSDC`
            : `${quote.direction === "down" ? "Protect" : "Freeze"} for ${usd(quote.quotedPremium)}`}
      </button>

      {done ? (
        <p className="text-sm text-up">
          {quote.direction === "down" ? "Protected." : "Frozen."} It is in <a className="underline" href="/positions">My holds</a>.
        </p>
      ) : null}

      <TxProgress steps={steps} />

      {cu !== null ? (
        <p className="text-xs text-faint">
          Measured compute units for this buy: {cu.toLocaleString("en-US")} (limit {PUBLIC_CONFIG.cuLimit.toLocaleString("en-US")}).
        </p>
      ) : null}

      <BurnerBadge burner={burner} />
    </div>
  );
}

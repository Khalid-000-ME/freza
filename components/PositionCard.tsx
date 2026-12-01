"use client";

import { useState } from "react";
import { PublicKey } from "@solana/web3.js";
import { payout, rungsPaid, settlementSide, toRaw } from "@/lib/pricing";
import { countdown, price, usd } from "@/lib/format";
import { formatDelivered } from "./DeliveredAmount";
import { SourceBadge } from "./SourceBadge";
import { TxProgress, type TxStep } from "./TxProgress";
import type { useBurnerWallet } from "@/lib/useBurnerWallet";

export type HeldPosition = {
  product: {
    id: string;
    assetId: string;
    label: string;
    class: "fare" | "fx" | "crypto" | "equity";
    direction: "up" | "down";
    priceCurrency: string;
    deliveredCurrency?: string;
    expiryTs: number;
    spotAtCreation: number;
    cap: number;
    rungCount: number;
    status: "open" | "expired" | "resolved";
    sourceKind: "pyth" | "attested" | "api" | "simulated";
    settlementPrice?: number;
    rungs: Array<{ index: number; strike: number; market: string; yesMint: string }>;
  };
  /** YES token balance per rung, same order as product.rungs. */
  balances: number[];
  /** Live spot, or the settlement price once resolved. */
  livePrice: number | null;
};

/**
 * One lock. Positions are RECONSTRUCTED from on-chain YES balances (§8.6) —
 * we store no user database, so nothing we could lose breaks your claim.
 */
export function PositionCard({
  position,
  burner,
  onChanged,
}: {
  position: HeldPosition;
  burner: ReturnType<typeof useBurnerWallet>;
  onChanged?: () => void;
}) {
  const { product, balances, livePrice } = position;
  const [steps, setSteps] = useState<TxStep[]>([]);
  const [busy, setBusy] = useState(false);

  const step = product.cap / product.rungCount;
  const held = Math.max(...balances, 0);
  const notional = held / step;
  const rungNotional = notional * step;
  const strikes = product.rungs.map((r) => r.strike);

  const referencePrice = product.settlementPrice ?? livePrice;
  const paidNow =
    referencePrice !== null && referencePrice !== undefined
      ? rungsPaid(referencePrice, strikes, product.direction)
      : null;
  const payoutNow =
    referencePrice !== null && referencePrice !== undefined
      ? payout(referencePrice, strikes, rungNotional, product.direction)
      : null;

  const lockedValue =
    product.class === "fx" && product.deliveredCurrency
      ? formatDelivered(notional * product.spotAtCreation, product.deliveredCurrency)
      : `${price(product.spotAtCreation, product.priceCurrency)}`;

  async function act(kind: "claim" | "unlock") {
    if (!burner.client || !burner.publicKey) return;
    setBusy(true);
    try {
      const targets = product.rungs.filter((r, i) => {
        if (balances[i] <= 0) return false;
        if (kind === "unlock") return true;
        return (
          referencePrice !== null &&
          referencePrice !== undefined &&
          settlementSide(referencePrice, r.strike, product.direction) === "yes"
        );
      });

      if (targets.length === 0) {
        setSteps([{ label: "Nothing to do", status: "failed", error: "no eligible steps" }]);
        return;
      }

      setSteps(
        targets.map((r) => ({
          label: `${kind === "claim" ? "Claim" : "Unlock"} step ${r.index + 1}`,
          status: "pending" as const,
        })),
      );

      for (let i = 0; i < targets.length; i++) {
        const r = targets[i];
        setSteps((s) => s.map((x, j) => (j === i ? { ...x, status: "sending" } : x)));
        const market = new PublicKey(r.market);
        const sig =
          kind === "claim"
            ? await burner.client.send.claimWinnings(market)
            : await burner.client.send.swap(
                market,
                "yesToUsdc",
                toRaw(balances[product.rungs.indexOf(r)]),
                1,
              );
        setSteps((s) => s.map((x, j) => (j === i ? { ...x, status: "done", signature: sig } : x)));
      }

      await burner.refresh();
      onChanged?.();
    } catch (e) {
      setSteps((s) => [
        ...s,
        { label: `${kind} failed`, status: "failed", error: e instanceof Error ? e.message : String(e) },
      ]);
    } finally {
      setBusy(false);
    }
  }

  const resolved = product.status === "resolved";

  return (
    <div className="card space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-semibold">{product.label}</h3>
          <p className="text-xs text-slate-400">
            {product.class === "fx" ? "Guaranteed to arrive" : "Locked price"}: {lockedValue}
          </p>
        </div>
        <SourceBadge kind={product.sourceKind} />
      </div>

      <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <div>
          <p className="label">Covered</p>
          <p className="font-semibold">{usd(notional, 0)}</p>
        </div>
        <div>
          <p className="label">{resolved ? "Settled at" : "Live now"}</p>
          <p className="font-semibold">
            {referencePrice !== null && referencePrice !== undefined
              ? price(referencePrice, product.priceCurrency)
              : "—"}
          </p>
        </div>
        <div>
          <p className="label">{resolved ? "Steps paid" : "Steps in the money"}</p>
          <p className="font-semibold">
            {paidNow ?? "—"} / {product.rungCount}
          </p>
        </div>
        <div>
          <p className="label">{resolved ? "Payout" : "If it settled now"}</p>
          <p className="font-semibold text-freza">
            {payoutNow !== null && payoutNow !== undefined ? usd(payoutNow) : "—"}
          </p>
        </div>
      </div>

      <p className="text-xs text-slate-400">
        {resolved
          ? "Resolved from the published observation. Claim burns each winning step for 1 mUSDC."
          : `Settles in ${countdown(product.expiryTs)}.`}
      </p>

      <div className="flex gap-3">
        {resolved ? (
          <button type="button" className="btn-primary" disabled={busy} onClick={() => act("claim")}>
            {busy ? "Claiming…" : "Claim"}
          </button>
        ) : (
          <button type="button" className="btn-ghost" disabled={busy} onClick={() => act("unlock")}>
            {busy ? "Unlocking…" : "Unlock early"}
          </button>
        )}
      </div>

      {!resolved ? (
        <p className="text-xs text-slate-500">
          Unlocking returns the current market value of your cover, which may be less than you
          paid.
        </p>
      ) : null}

      <TxProgress steps={steps} />
    </div>
  );
}

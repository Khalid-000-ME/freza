"use client";

import { useState } from "react";
import { PublicKey } from "@solana/web3.js";
import { rungsPaid, settlementSide, toRaw } from "@/lib/pricing";
import { countdown, price, usd } from "@/lib/format";
import { SourceBadge } from "./SourceBadge";
import { TxProgress, type TxStep } from "./TxProgress";
import { BookFlight } from "./BookFlight";
import type { DemoTicket } from "@/lib/tickets";
import type { useBurnerWallet } from "@/lib/useBurnerWallet";

export type HeldPosition = {
  product: {
    id: string;
    assetId: string;
    label: string;
    class: "fare";
    direction: "up" | "down";
    priceCurrency: string;
    expiryTs: number;
    spotAtCreation: number;
    cap: number;
    rungCount: number;
    status: "open" | "expired" | "resolved" | "refunding" | "refunded";
    refundReason?: string;
    refunds?: Array<{ holder: string; amount: number }>;
    route?: { from: string; to: string; date: string; cabin: string } | null;
    sourceKind: "attested" | "simulated";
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
  onBooked,
}: {
  position: HeldPosition;
  burner: ReturnType<typeof useBurnerWallet>;
  onChanged?: () => void;
  onBooked?: (t: DemoTicket) => void;
}) {
  const { product, balances, livePrice } = position;
  const [steps, setSteps] = useState<TxStep[]>([]);
  const [busy, setBusy] = useState(false);
  const [booking, setBooking] = useState(false);

  const step = product.cap / product.rungCount;
  const strikes = product.rungs.map((r) => r.strike);

  /*
   * Each YES token pays 1 mUSDC if its rung hits, and rungs do not all hold the
   * same amount — tail rungs land less cover after price impact. So the payout
   * is the SUM of what each winning rung actually holds, read from the chain,
   * never a single balance multiplied by a count.
   */
  const referencePrice = product.settlementPrice ?? livePrice;
  const hasPrice = referencePrice !== null && referencePrice !== undefined;
  const paidNow = hasPrice ? rungsPaid(referencePrice, strikes, product.direction) : null;
  const payoutNow = hasPrice
    ? product.rungs.reduce(
        (sum, r, i) =>
          settlementSide(referencePrice, r.strike, product.direction) === "yes"
            ? sum + (balances[i] ?? 0)
            : sum,
        0,
      )
    : null;

  /* Seats, from the best-filled rung: each seat is fare x step of cover per rung. */
  const best = Math.max(...balances, 0);
  const seats = Math.max(1, Math.round(best / (product.spotAtCreation * step)));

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
  const refunded = product.status === "refunded" || product.status === "refunding";
  const me = burner.publicKey?.toBase58();
  const myRefund = (product.refunds ?? []).filter((r) => r.holder === me).reduce((s, r) => s + r.amount, 0);

  if (refunded) {
    return (
      <div className="card space-y-2">
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-medium">{product.label}</h3>
          <span className="chip">{product.status === "refunded" ? "Refunded" : "Refunding"}</span>
        </div>
        <p className="text-sm text-dim">
          No fare reading was recorded at settlement, so nobody can say which way the fare went. Instead of guessing, every
          holder gets their fee back.
        </p>
        <p className="stat text-2xl text-text">{myRefund > 0 ? `${usd(myRefund)} returned` : "Refund on its way"}</p>
      </div>
    );
  }

  return (
    <div className="card space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-medium">{product.label}</h3>
          <p className="text-xs text-dim">
            {product.direction === "down" ? "Drop protection on" : "Fare held at"} {usd(product.spotAtCreation)} ×{" "}
            {seats} seat{seats > 1 ? "s" : ""}
          </p>
        </div>
        <SourceBadge kind={product.sourceKind} />
      </div>

      <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
        <div className="rounded-2xl bg-surface-2 p-3">
          <p className="label">{product.direction === "down" ? "Fare protected" : "Fare held"}</p>
          <p className="stat mt-1 text-2xl">{usd(product.spotAtCreation)}</p>
        </div>
        <div className="rounded-2xl bg-surface-2 p-3">
          <p className="label">{resolved ? "Settled fare" : "Fare now"}</p>
          <p className="stat mt-1 text-2xl">
            {referencePrice !== null && referencePrice !== undefined
              ? price(referencePrice, product.priceCurrency)
              : "—"}
          </p>
        </div>
        <div className="rounded-2xl bg-surface-2 p-3">
          <p className="label">{resolved ? "Steps paid" : "Steps in the money"}</p>
          <p className="stat mt-1 text-2xl">
            {paidNow ?? "—"} / {product.rungCount}
          </p>
        </div>
        <div className="rounded-2xl bg-surface-2 p-3">
          <p className="label">{resolved ? "Payout" : "If it settled now"}</p>
          <p className="stat mt-1 text-2xl text-text">
            {payoutNow !== null && payoutNow !== undefined ? usd(payoutNow) : "—"}
          </p>
        </div>
      </div>

      <p className="text-xs text-dim">
        {resolved
          ? "Resolved from the published observation. Claim burns each winning step for 1 mUSDC."
          : `Settles in ${countdown(product.expiryTs)}.`}
      </p>

      {booking && product.route ? (
        <BookFlight
          route={product.route}
          productId={product.id}
          seats={seats}
          heldFare={product.spotAtCreation}
          strikes={strikes}
          balances={balances}
          direction={product.direction}
          burner={burner}
          onClose={() => setBooking(false)}
          onBooked={(t) => {
            setBooking(false);
            onBooked?.(t);
          }}
        />
      ) : null}

      <div className="flex flex-wrap gap-3">
        {product.route && product.direction === "up" && !booking ? (
          <button type="button" className="btn-primary" onClick={() => setBooking(true)}>
            Book this flight
          </button>
        ) : null}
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
        <p className="text-xs text-faint">
          Unlocking returns the current market value of your cover, which may be less than you
          paid.
        </p>
      ) : null}

      <TxProgress steps={steps} />
    </div>
  );
}

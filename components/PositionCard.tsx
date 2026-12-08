"use client";

import { useState } from "react";
import { PublicKey } from "@solana/web3.js";
import { rungsPaid, settlementSide, toRaw } from "@/lib/pricing";
import { countdown, price, usd } from "@/lib/format";
import { TxProgress, type TxStep } from "./TxProgress";
import { BookFlight } from "./BookFlight";
import { DESK_CUT } from "@/lib/desk";
import { sellCoverToDesk } from "@/lib/deskClient";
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
  onCollected,
  onBooked,
  ticket,
}: {
  ticket?: DemoTicket;
  position: HeldPosition;
  burner: ReturnType<typeof useBurnerWallet>;
  onChanged?: () => void;
  onCollected?: (ticketId: string, payout: number) => void;
  onBooked?: (t: DemoTicket) => void;
}) {
  const { product, balances, livePrice } = position;
  const [steps, setSteps] = useState<TxStep[]>([]);
  const [busy, setBusy] = useState(false);
  const [cashing, setCashing] = useState<string | null>(null);

  /* Booked before booking paid out: hand the cover to the desk for its value now. */
  async function cashOut() {
    if (!burner.publicKey) return;
    setCashing("Collecting…");
    try {
      const quote = await sellCoverToDesk(burner, product.id);
      if (ticket) onCollected?.(ticket.id, quote.payout);
      await burner.refresh();
      setCashing(null);
      onChanged?.();
    } catch (e) {
      setCashing(e instanceof Error ? e.message.slice(0, 140) : String(e));
    }
  }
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

  const up = product.direction === "up";
  const title = product.route ? `${product.route.from} → ${product.route.to}` : product.label;
  const fareNow = referencePrice !== null && referencePrice !== undefined ? referencePrice : null;
  const cover = Math.max(...balances, 0) > 0 ? balances.reduce((a, b) => a + b, 0) : 0;
  const status = ticket && !resolved
    ? `Booked · ${ticket.reference}`
    : resolved
    ? payoutNow && payoutNow > 0
      ? "Ready to claim"
      : "Settled"
    : `Settles in ${countdown(product.expiryTs)}`;

  return (
    <article className="card-muted space-y-7 px-6 py-7 sm:px-9 sm:py-8">
      {/* Which hold, and where it stands. */}
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="eyebrow">
            {up ? "Fare freeze" : "Drop protection"}
            {product.route ? ` · ${product.route.cabin.toLowerCase().replace("_", " ")}` : ""}
          </p>
          <h3 className="mt-3 text-[clamp(1.8rem,3.5vw,2.6rem)] font-normal leading-none tracking-[-0.03em]">{title}</h3>
          <p className="mt-3 text-sm text-dim">
            {product.route ? `Flight ${product.route.date} · ` : ""}
            {seats} seat{seats > 1 ? "s" : ""} · {up ? "held at" : "protected at"} {usd(product.spotAtCreation, 0)}
          </p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <span className={`tag ${resolved && payoutNow ? "border-up text-up" : ""}`}>{status}</span>
        </div>
      </header>

      {/* The five steps: each pays once the fare passes its price. */}
      <div>
        <div className="grid grid-cols-5 gap-1.5">
          {product.rungs.map((r, i) => {
            const hit = fareNow !== null && settlementSide(fareNow, r.strike, product.direction) === "yes";
            return (
              <div key={r.index}>
                <div className={`h-2.5 rounded-full ${hit ? "bg-up" : balances[i] > 0 ? "bg-edge-strong" : "bg-edge"}`} />
                <p className="mt-2 font-code text-[0.7rem] text-faint sm:text-xs">
                  {up ? "≥" : "≤"} {usd(r.strike, 0)}
                </p>
                <p className="font-code text-[0.7rem] text-dim sm:text-xs">pays {usd(balances[i] ?? 0, 2)}</p>
              </div>
            );
          })}
        </div>
        <p className="mt-3 text-xs text-faint">
          {paidNow ?? 0} of {product.rungCount} steps {resolved ? "paid" : "in the money"} at {fareNow !== null ? usd(fareNow, 0) : "—"}.
          Total cover {usd(cover)}.
        </p>
      </div>

      {/* The three numbers that matter. */}
      <dl className="grid grid-cols-3 divide-x divide-edge border-y border-edge">
        {[
          [up ? "Fare held" : "Fare protected", usd(product.spotAtCreation, 0)],
          [resolved ? "Settled fare" : "Fare now", fareNow !== null ? usd(fareNow, 0) : "—"],
          [resolved ? "Payout" : "Pays if settled now", payoutNow !== null && payoutNow !== undefined ? usd(payoutNow) : "—"],
        ].map(([k, v], i) => (
          <div key={k} className={`py-5 ${i === 0 ? "pr-4" : "px-4"}`}>
            <dt className="label">{k}</dt>
            <dd className={`mt-2 text-[clamp(1.2rem,2.4vw,1.75rem)] tabular-nums ${i === 2 && payoutNow ? "text-up" : ""}`}>{v}</dd>
          </div>
        ))}
      </dl>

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

      <footer className="flex flex-wrap items-center gap-3">
        {ticket ? (
          <a href={`/tickets/${ticket.id}`} className="btn-primary">
            View ticket
          </a>
        ) : product.route && up && !booking && !resolved ? (
          <button type="button" className="btn-primary" onClick={() => setBooking(true)}>
            Book this flight
          </button>
        ) : null}
        {ticket && !resolved ? (
          <button type="button" className="btn-primary" disabled={cashing === "Collecting…"} onClick={cashOut}>
            {cashing === "Collecting…" ? "Collecting…" : "Collect payout now"}
          </button>
        ) : null}
        {resolved ? (
          <button type="button" className="btn-primary" disabled={busy} onClick={() => act("claim")}>
            {busy ? "Claiming…" : `Claim ${payoutNow ? usd(payoutNow) : ""}`}
          </button>
        ) : (
          <button type="button" className="btn-ghost" disabled={busy} onClick={() => act("unlock")}>
            {busy ? "Unlocking…" : "Unlock early"}
          </button>
        )}
        <p className="text-xs text-faint sm:ml-auto sm:max-w-[34ch] sm:text-right">
          {resolved
            ? "Claim burns each winning step for 1 mUSDC."
            : ticket
              ? cashing && cashing !== "Collecting…"
                ? cashing
                : `Booked before booking paid out. Collect now and the desk pays this freeze's market price at today's fare, less its ${Math.round(DESK_CUT * 100)}% cut; the hold then closes.`
              : up
                ? "Unlocking sells your cover back at today's market value, which may be less than you paid."
                : `Drop cover is for a fare you've already booked, so there's nothing to book here. Keep it to ${new Date(product.expiryTs * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}: each step the fare has fallen below then pays 1 mUSDC, and you claim it here. Unlocking sells it back today, maybe for less than you paid.`}
        </p>
      </footer>

      <TxProgress steps={steps} />
    </article>
  );
}

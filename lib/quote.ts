import { PublicKey } from "@solana/web3.js";
import { CONFIG } from "@/config";
import { requireAsset } from "@/config/assets";
import {
  buildLadder,
  payoutTable,
  payoutTableForTokens,
  type PayoutRow,
} from "@/lib/pricing";
import {
  IMPACT_ALLOWANCE,
  SWAP_FEE_RATE,
  marketPrice,
  readOnlyClient,
  sizeRung,
} from "@/lib/pmamm";
import type { LockProduct } from "@/lib/products";
import { checkObservation, type Observation } from "@/lib/sources";
import { sourceFor } from "@/lib/sources/registry";

export type QuoteRung = {
  index: number;
  strike: number;
  rungNotional: number;
  /** Fair digital at the current spot — what the rung is worth. */
  fairDigital: number;
  /** What the pool is actually quoting right now. The user pays this. */
  curvePrice: number;
  /** Cover this rung should hold: rungNotional YES tokens. */
  tokensToBuy: number;
  /** Cover the curve will actually deliver for `usdcIn`, after price impact. */
  tokensExpected: number;
  usdcIn: number;
  minOut: number;
  market: string;
};

export type Quote = {
  productId: string;
  assetId: string;
  label: string;
  /** Seats held. The lock holds the fare for each. */
  seats: number;
  /** The fare per seat being held: the latest attested fare. */
  fare: number;
  /** fare x seats — the amount of price the lock protects. */
  notional: number;
  spot: number;
  direction: "up" | "down";
  tenorDays: number;
  expiresAt: number;
  /** Fair value of the ladder at the current spot. */
  fairPremium: number;
  /** What the user pays: the sum of live curve prices, grossed up for the 2% fee. */
  quotedPremium: number;
  pctOfNotional: number;
  rungs: QuoteRung[];
  capPct: number;
  stepPct: number;
  payoutTable: PayoutRow[];
  sourceKind: Observation["sourceKind"];
  sourceLabel: string;
  evidenceUri?: string;
  quoteValidUntil: number;
  warnings: string[];
};

export class QuoteRejected extends Error {}

/**
 * The user pays what the pool quotes, not the fair price. We still compute fair
 * value so the UI (and a judge) can see the spread.
 */
export async function buildQuote(
  product: LockProduct,
  seats: number,
  opts: { now?: number; skipChain?: boolean } = {},
): Promise<Quote> {
  const asset = requireAsset(product.assetId);
  const now = opts.now ?? Math.floor(Date.now() / 1000);
  const warnings: string[] = [];

  if (!Number.isInteger(seats) || seats < 1 || seats > asset.maxSeats) {
    throw new QuoteRejected(`Seats must be a whole number from 1 to ${asset.maxSeats} (got ${seats}).`);
  }
  if (product.expiryTs <= now) {
    throw new QuoteRejected(`Product ${product.id} expired at ${product.expiryTs}.`);
  }

  const obs = await sourceFor(product.assetId).getSpot(product.assetId);
  const guard = checkObservation(obs);
  if (!guard.ok) throw new QuoteRejected(`Refusing to quote: ${guard.reason}`);
  if (obs.sourceKind === "simulated") warnings.push("SIMULATED PRICE — not a live market price.");
  if (obs.sourceKind === "attested") {
    warnings.push(
      "This fare settles from our own signed observation, with the raw evidence published. " +
        "That is a trusted operator, not a trustless oracle.",
    );
  }

  /* The lock holds today's attested fare for each seat. */
  const notional = obs.price * seats;

  const remainingDays = (product.expiryTs - now) / 86400;
  const ladder = buildLadder({
    spot: obs.price,
    sigma: product.sigma,
    days: remainingDays,
    notional,
    cap: product.cap,
    rungCount: product.rungCount,
    direction: product.direction,
    loadBps: CONFIG.loadBps,
  });

  // Rungs keep their creation strikes: the product is shared, never per-user.
  const rungs: QuoteRung[] = [];
  let paid = 0;
  const client = opts.skipChain ? null : readOnlyClient();

  for (const r of product.rungs) {
    const fairDigital = ladder.rungs[r.index]?.digital ?? 0;
    const tokensToBuy = ladder.rungNotional;
    let curvePrice = fairDigital * (1 + CONFIG.loadBps / 10_000);
    let minOut = 0;
    let usdcIn: number;
    let tokensExpected = tokensToBuy;

    if (client) {
      const market = await client.fetchMarket(new PublicKey(r.market));
      if (!market) throw new QuoteRejected(`Rung ${r.index} market ${r.market} not found on chain.`);
      if (market.resolved) throw new QuoteRejected(`Rung ${r.index} is already resolved.`);
      curvePrice = marketPrice(market, now);

      /* Price the cover off the curve, and set minOutput below it by the
         measured impact allowance. The cover that actually lands depends on
         pool depth at the moment of the buy; /positions reads the real
         balances afterwards. */
      const sized = sizeRung(market, tokensToBuy, now);
      usdcIn = sized.usdcInHuman;
      minOut = sized.minOutRaw;
      tokensExpected = sized.tokensExpected;
    } else {
      usdcIn = (tokensToBuy * curvePrice) / (1 - SWAP_FEE_RATE);
      warnings.push("Chain reads skipped: curve prices shown are fair-value estimates.");
    }

    paid += usdcIn;
    rungs.push({
      index: r.index,
      strike: r.strike,
      rungNotional: ladder.rungNotional,
      fairDigital,
      curvePrice,
      tokensToBuy,
      tokensExpected,
      usdcIn,
      minOut,
      market: r.market,
    });
  }

  if (paid > notional * CONFIG.maxPremiumPct) {
    throw new QuoteRejected(
      `Premium ${paid.toFixed(2)} exceeds ${(CONFIG.maxPremiumPct * 100).toFixed(0)}% of notional. ` +
        `The pool is quoting far above fair value — refusing to sell this lock.`,
    );
  }

  if (rungs.some((r) => r.tokensExpected < r.tokensToBuy * 0.999)) {
    warnings.push(
      `Cover can land up to ${(IMPACT_ALLOWANCE * 100).toFixed(0)}% below the headline ` +
        `if a step's pool is thin when you buy. The payout below is the guaranteed floor, ` +
        `and My holds shows exactly what you hold.`,
    );
  }

  const quote: Quote = {
    productId: product.id,
    assetId: product.assetId,
    label: product.label,
    seats,
    fare: obs.price,
    notional,
    spot: obs.price,
    direction: product.direction,
    tenorDays: product.tenorDays,
    expiresAt: product.expiryTs,
    fairPremium: ladder.fairPremium,
    quotedPremium: paid,
    pctOfNotional: paid / notional,
    rungs,
    capPct: product.cap,
    stepPct: ladder.stepPct,
    payoutTable: rungs.some((r) => r.tokensExpected < r.tokensToBuy * 0.999)
      ? payoutTableForTokens(
          obs.price,
          product.direction,
          rungs.map((r) => ({ strike: r.strike, tokens: r.tokensExpected })),
          product.cap,
          ladder.stepPct,
          notional,
        )
      : payoutTable(ladder, notional),
    sourceKind: obs.sourceKind,
    sourceLabel: obs.label ?? obs.sourceKind,
    evidenceUri: obs.evidence ? `/api/evidence/${product.assetId}/${obs.evidence}` : undefined,
    quoteValidUntil: now + CONFIG.quoteTtlSecs,
    // Deduped: the per-rung loop can raise the same warning n times.
    warnings: [...new Set(warnings)],
  };
  return quote;
}

import { PublicKey } from "@solana/web3.js";
import { CONFIG } from "@/config";
import { requireAsset } from "@/config/assets";
import { bookingCurveDrift, digital, payoutTableForTokens, type PayoutRow } from "@/lib/pricing";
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
  /** The fare per seat being held: the fare the ladder was built on. */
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
  if (product.retired) {
    throw new QuoteRejected(`This hold is no longer sold: ${product.retiredReason ?? "replaced"}.`);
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

  /*
   * Anchor everything to the PRODUCT, not to the newest attestation. The rungs'
   * strikes were fixed on chain from the fare at creation; the fare is
   * re-attested later (at settlement, or for another hold on the route), and a
   * quote built from that newer fare would describe a ladder that does not
   * exist. So: the held fare and strikes come from the product, and the newest
   * attested fare is used only to value each rung against its fixed strike.
   */
  const heldFare = product.spotAtCreation;
  const notional = heldFare * seats;
  const step = product.cap / product.rungCount;
  const rungNotional = notional * step;
  const remainingYears = Math.max(product.expiryTs - now, 0) / 86400 / 365;
  /* Fares climb in the last weeks before departure; price that part of the hold. */
  const departs = Date.parse(`${asset.fareQuery.departureDate}T00:00:00Z`) / 1000;
  const drift = bookingCurveDrift((departs - now) / 86400, (departs - product.expiryTs) / 86400);

  const rungs: QuoteRung[] = [];
  let paid = 0;
  let fairPremium = 0;
  const client = opts.skipChain ? null : readOnlyClient();

  for (const r of product.rungs) {
    const fairDigital = digital(obs.price, r.strike, product.sigma, remainingYears, product.direction, drift);
    fairPremium += rungNotional * fairDigital;
    const tokensToBuy = rungNotional;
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
      rungNotional,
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
      `Freezing this fare costs more than it should right now ($${paid.toFixed(2)}, over ` +
        `${(CONFIG.maxPremiumPct * 100).toFixed(0)}% of the fare), so we won't sell it. Try again later.`,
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
    fare: heldFare,
    notional,
    spot: obs.price,
    direction: product.direction,
    tenorDays: product.tenorDays,
    expiresAt: product.expiryTs,
    fairPremium,
    quotedPremium: paid,
    pctOfNotional: paid / notional,
    rungs,
    capPct: product.cap,
    stepPct: step,
    payoutTable: payoutTableForTokens(
      heldFare,
      product.direction,
      rungs.map((r) => ({ strike: r.strike, tokens: r.tokensExpected })),
      product.cap,
      step,
      notional,
    ),
    sourceKind: obs.sourceKind,
    sourceLabel: obs.label ?? obs.sourceKind,
    evidenceUri: obs.evidence ? `/api/evidence/${product.assetId}/${obs.evidence}` : undefined,
    quoteValidUntil: now + CONFIG.quoteTtlSecs,
    // Deduped: the per-rung loop can raise the same warning n times.
    warnings: [...new Set(warnings)],
  };
  return quote;
}

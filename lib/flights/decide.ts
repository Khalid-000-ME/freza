import { CONFIG } from "@/config/public-pricing";
import { bookingCurveDrift, buildLadder, digital, horizonSigma, payout } from "@/lib/pricing";

/**
 * The terms a fare hold would have for this fare. Pure: the real pricing engine.
 *
 * Two inputs come from evidence rather than guesswork:
 *  - volatility, measured from this route's own 14-day fare moves when a price
 *    history exists, never below the configured floor;
 *  - expected rise, from the booking curve, for any part of the hold that falls
 *    in the last three weeks before departure.
 */
export function holdEstimate(
  fare: number,
  departDate: string,
  sigmaFloor: number,
  history: number[] = [],
  nowSecs = Date.now() / 1000,
  /** "rise": pays as the fare climbs. "drop": pays as it falls, for someone who has booked. */
  protects: "rise" | "drop" = "rise",
) {
  const direction = protects === "rise" ? "up" : "down";
  const departs = Date.parse(`${departDate}T00:00:00Z`) / 1000;
  const daysOut = Math.floor((departs - nowSecs) / 86400);
  /* A hold runs 14 days and must end before the flight leaves. */
  const days = Math.min(14, daysOut - 1);
  if (!(days >= 1) || !(fare > 0)) return null;

  const measured = horizonSigma(history, 14);
  const sigma = Math.max(sigmaFloor, measured ?? 0);
  const drift = bookingCurveDrift(daysOut, daysOut - days);

  const cap = 0.25;
  const l = buildLadder({ spot: fare, sigma, days, notional: fare, cap, rungCount: 5, direction, drift });
  const needed = Math.min(l.rungs.length, Math.max(1, Math.ceil(l.quotedPremium / l.rungNotional)));
  const strike = l.rungs[needed - 1].strike;
  return {
    days,
    daysOut,
    fee: l.quotedPremium,
    feePct: l.pctOfNotional,
    protects,
    /** Fare at which the payout stops growing: +25% for rise, -25% for drop. */
    capFare: fare * (protects === "rise" ? 1 + cap : 1 - cap),
    maxPayout: fare * cap,
    breakEvenFare: strike,
    breakEvenChance: digital(fare, strike, sigma, days / 365, direction, drift),
    sigma,
    sigmaSource: measured !== null && measured >= sigmaFloor ? ("measured" as const) : ("floor" as const),
    measuredSigma: measured,
    /** Expected rise over the hold from the booking curve, as a fraction. */
    expectedRise: Math.expm1(drift),
    /**
     * What the trip really costs per seat where the fare ends, fee included.
     * Rise: you buy at the end fare, less the payout. Drop: you paid `fare`
     * already, and the payout comes back to you.
     */
    totalCost: [-0.15, 0, 0.1, 0.2, 0.3].map((move) => {
      const end = fare * (1 + move);
      const paid = payout(end, l.rungs.map((r) => r.strike), l.rungNotional, direction);
      const ticket = protects === "rise" ? end : fare;
      return { move, end, paid, total: ticket + l.quotedPremium - paid, without: ticket };
    }),
    /** Too expensive to sell: past the premium cap the app refuses holds. */
    tooSteep: l.pctOfNotional > CONFIG.maxPremiumPct,
  };
}

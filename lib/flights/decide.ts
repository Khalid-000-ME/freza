import { buildLadder, digital } from "@/lib/pricing";

/** The terms a fare hold would have for this fare. Pure: the real pricing engine. */
export function holdEstimate(fare: number, departDate: string, sigma: number, nowSecs = Date.now() / 1000) {
  const departs = Date.parse(`${departDate}T00:00:00Z`) / 1000;
  /* A hold runs 14 days, and must end before the flight leaves. */
  const days = Math.min(14, Math.floor((departs - nowSecs) / 86400) - 1);
  if (!(days >= 1) || !(fare > 0)) return null;

  const cap = 0.25;
  const l = buildLadder({ spot: fare, sigma, days, notional: fare, cap, rungCount: 5, direction: "up" });
  /* The first step at which the payout covers the fee. */
  const needed = Math.min(l.rungs.length, Math.max(1, Math.ceil(l.quotedPremium / l.rungNotional)));
  const strike = l.rungs[needed - 1].strike;
  return {
    days,
    fee: l.quotedPremium,
    feePct: l.pctOfNotional,
    capFare: fare * (1 + cap),
    maxPayout: fare * cap,
    breakEvenFare: strike,
    breakEvenChance: digital(fare, strike, sigma, days / 365, "up"),
  };
}

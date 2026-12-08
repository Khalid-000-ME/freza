#!/usr/bin/env node
/**
 * How big must the desk's cut be?
 *
 *   node scripts/measure-desk-margin.cjs
 *
 * At booking the desk buys the customer's cover and pays for it now; at the end
 * of the hold it collects whatever the cover settles at. If the fare falls back
 * in between, the desk loses. This replays every hold that could have been sold
 * on each route's saved fare history (the cheapest fare for the departure date,
 * once a day), books it on every day it was in the money (when people book: the
 * fare has risen), and finds the cut at which the desk breaks even, two ways:
 *
 *   flat   pay what the cover would pay if the hold settled at today's fare,
 *          less a cut (the old rule)
 *   market pay each step's fair price today (the chance it still pays at the
 *          end, from the fare, its volatility and the days left), less a cut.
 *          What the desk pays now (lib/desk.ts).
 */
const fs = require("node:fs");
const path = require("node:path");
const P = require("../lib/pricing-core.cjs");
const { histories } = require("../lib/fareHistory.cjs");

const HOLD_DAYS = 14;
const CAP = 0.25;
const SIGMA_FLOOR = 0.75;

function replay(prices, sigma) {
  const flat = { paid: 0, settled: 0 };
  const market = { paid: 0, settled: 0 };
  let bookings = 0;
  for (let i = 0; i + HOLD_DAYS < prices.length; i++) {
    const L = P.buildLadder({ spot: prices[i], sigma, days: HOLD_DAYS, notional: prices[i], cap: CAP, rungCount: 5, direction: "up" });
    const strikes = L.rungs.map((r) => r.strike);
    const end = P.payout(prices[i + HOLD_DAYS], strikes, L.rungNotional, "up");
    for (let j = i + 1; j < i + HOLD_DAYS; j++) {
      const worth = P.payout(prices[j], strikes, L.rungNotional, "up");
      if (worth <= 0) continue;
      const years = (HOLD_DAYS - (j - i)) / 365;
      const fair = strikes.reduce((s, k) => s + P.digital(prices[j], k, sigma, years, "up") * L.rungNotional, 0);
      flat.paid += worth;
      flat.settled += end;
      market.paid += fair;
      market.settled += end;
      bookings++;
    }
  }
  return { flat, market, bookings };
}

const pct = (r) => `${((1 - r.settled / r.paid) * 100).toFixed(1)}%`;
const all = { flat: { paid: 0, settled: 0 }, market: { paid: 0, settled: 0 }, bookings: 0 };
for (const { route, prices } of histories()) {
  if (prices.length <= HOLD_DAYS + 2) {
    console.log(`${route}: not enough history (${prices.length} days)`);
    continue;
  }
  const sigma = Math.max(SIGMA_FLOOR, P.horizonSigma(prices, HOLD_DAYS) ?? 0);
  const r = replay(prices, sigma);
  console.log(`${route}: ${r.bookings} bookings in the money · break-even cut: flat ${pct(r.flat)}, market ${pct(r.market)}`);
  for (const k of ["flat", "market"]) {
    all[k].paid += r[k].paid;
    all[k].settled += r[k].settled;
  }
  all.bookings += r.bookings;
}
if (all.bookings > 0) {
  console.log(`\nAll routes (${all.bookings} bookings): break-even cut flat ${pct(all.flat)}, market ${pct(all.market)}.`);
}

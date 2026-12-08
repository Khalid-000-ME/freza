#!/usr/bin/env node
/**
 * Backtest: if a 14-day fare hold had been sold on every past day of a route's
 * saved fare history, what would the fees have been, and what would it have paid?
 *
 *   node scripts/backtest-holds.cjs
 *
 * Uses each route's real daily fare history (lib/fareHistory.cjs: Google's
 * price history where it gave one, plus our own daily record). Compares the
 * hand-set volatility the app shipped with against the volatility measured from
 * 14-day moves on the route itself.
 */
const P = require("../lib/pricing-core.cjs");

const { histories } = require("../lib/fareHistory.cjs");
const HOLD_DAYS = 14;
const CAP = 0.25;

function run(prices, sigma) {
  let fees = 0;
  let pays = 0;
  let paid = 0;
  for (let i = 0; i + HOLD_DAYS < prices.length; i++) {
    const L = P.buildLadder({
      spot: prices[i],
      sigma,
      days: HOLD_DAYS,
      notional: prices[i],
      cap: CAP,
      rungCount: 5,
      direction: "up",
    });
    const pay = P.payout(prices[i + HOLD_DAYS], L.rungs.map((r) => r.strike), L.rungNotional, "up");
    fees += L.quotedPremium;
    pays += pay;
    if (pay > 0) paid++;
  }
  return { holds: prices.length - HOLD_DAYS, fees, pays, paid };
}

for (const { route: file, prices } of histories()) {
  if (prices.length <= HOLD_DAYS + 2) {
    console.log(`${file}: not enough history (${prices.length} points)`);
    continue;
  }
  const moves = [];
  for (let i = 0; i + HOLD_DAYS < prices.length; i++) moves.push(Math.log(prices[i + HOLD_DAYS] / prices[i]));
  const mean = moves.reduce((a, b) => a + b, 0) / moves.length;
  const sd = Math.sqrt(moves.reduce((a, b) => a + (b - mean) ** 2, 0) / (moves.length - 1));
  const sigma = sd / Math.sqrt(HOLD_DAYS / 365);

  console.log(`${file.slice(0, 7)}: 14-day move sd ${sd.toFixed(3)}, horizon volatility ${(sigma * 100).toFixed(0)}%`);
  for (const [label, s] of [["shipped 35%", 0.35], [`measured ${(sigma * 100).toFixed(0)}%`, sigma]]) {
    const r = run(prices, s);
    console.log(
      `  priced at ${label.padEnd(13)} ${r.holds} holds · fees $${r.fees.toFixed(0)} · paid $${r.pays.toFixed(0)} ` +
        `(${r.paid} paid out) · payout/fees ${(r.pays / r.fees).toFixed(2)}x · keeper ${r.fees - r.pays >= 0 ? "+" : "-"}$${Math.abs(r.fees - r.pays).toFixed(0)}`,
    );
  }
}

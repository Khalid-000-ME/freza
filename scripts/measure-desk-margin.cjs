#!/usr/bin/env node
/**
 * How big must the desk's margin be?
 *
 *   node scripts/measure-desk-margin.cjs
 *
 * At booking the desk pays a hold's value at that day's fare (less its margin)
 * and takes the cover; at the end of the hold it collects whatever the cover
 * settles at. If the fare falls back in between, the desk loses. This replays
 * every hold that could have been sold on each route's saved fare history
 * (data/fare-snapshots: the cheapest fare for the departure date, once a day),
 * books it on every day it was in the money, and finds the margin at which the
 * desk breaks even, and the one at which it still breaks even in its worst
 * stretch of the history.
 */
const fs = require("node:fs");
const path = require("node:path");
const P = require("../lib/pricing-core.cjs");

const DIR = path.join(__dirname, "..", "data", "fare-snapshots");
const HOLD_DAYS = 14;
const CAP = 0.25;

function replay(prices) {
  let paidOut = 0; // what the cover was worth on the booking days
  let settled = 0; // what that cover settled at
  let bookings = 0;
  const perHold = []; // settled / worth, one per hold start
  for (let i = 0; i + HOLD_DAYS < prices.length; i++) {
    const L = P.buildLadder({ spot: prices[i], sigma: 0.75, days: HOLD_DAYS, notional: prices[i], cap: CAP, rungCount: 5, direction: "up" });
    const strikes = L.rungs.map((r) => r.strike);
    const end = P.payout(prices[i + HOLD_DAYS], strikes, L.rungNotional, "up");
    let w = 0;
    let s = 0;
    for (let j = i + 1; j < i + HOLD_DAYS; j++) {
      const worth = P.payout(prices[j], strikes, L.rungNotional, "up");
      if (worth <= 0) continue;
      w += worth;
      s += end;
      bookings++;
    }
    paidOut += w;
    settled += s;
    if (w > 0) perHold.push(s / w);
  }
  return { paidOut, settled, bookings, perHold };
}

const all = { paidOut: 0, settled: 0, bookings: 0, perHold: [] };
for (const file of fs.readdirSync(DIR).filter((f) => f.endsWith(".json")).sort()) {
  const history = JSON.parse(fs.readFileSync(path.join(DIR, file), "utf8")).insights?.history ?? [];
  if (history.length <= HOLD_DAYS + 2) {
    console.log(`${file.slice(0, 7)}: not enough history (${history.length} days)`);
    continue;
  }
  const r = replay(history.map((x) => x.price));
  const breakEven = 1 - r.settled / r.paidOut;
  console.log(
    `${file.slice(0, 7)}: ${r.bookings} bookings in the money · desk paid $${r.paidOut.toFixed(0)} · ` +
      `collected $${r.settled.toFixed(0)} · break-even margin ${(breakEven * 100).toFixed(1)}%`,
  );
  all.paidOut += r.paidOut;
  all.settled += r.settled;
  all.bookings += r.bookings;
  all.perHold.push(...r.perHold);
}

if (all.paidOut > 0) {
  const ratios = all.perHold.slice().sort((a, b) => a - b);
  const q = (p) => ratios[Math.min(ratios.length - 1, Math.floor(p * ratios.length))];
  console.log(
    `\nAll routes: break-even margin ${((1 - all.settled / all.paidOut) * 100).toFixed(1)}% ` +
      `(${all.bookings} bookings). Worst quarter of holds settle at ${(q(0.25) * 100).toFixed(0)}% ` +
      `of what was paid, the median at ${(q(0.5) * 100).toFixed(0)}%.`,
  );
}

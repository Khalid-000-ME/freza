import { bookingCurveDrift, digital, settlementSide } from "@/lib/pricing";

/*
 * The desk buys a customer's cover when they book, and pays for it in the same
 * transaction. It pays each step's market price: the chance that step still pays
 * at the end of the hold, worked out from today's fare, the route's volatility
 * and the days left, the same way freezes are priced. Less the desk's cut, which
 * pays for the times the model is wrong and the fare falls back.
 *
 * Measured, not guessed: scripts/measure-desk-margin.cjs replays every hold on
 * the saved fare histories, booked on each day the fare had risen. Paying the
 * market price, the desk breaks even at a 21% cut on the routes on sale
 * (London-New York and Singapore-Tokyo together); 30% leaves a buffer. New
 * York-Los Angeles in holiday week needed 39%, one reason it is not sold.
 * Re-run it as more history is saved.
 */
export const DESK_CUT = 0.3;

/** The desk keeps at least this much mUSDC after any payout. */
export const RESERVE_FLOOR = 50;

export type DeskStep = {
  strike: number;
  /** Cover tokens the customer holds on this step. */
  held: number;
  /** Chance this step pays at the end of the hold, priced today. */
  price: number;
  /** Pays if the hold settled at today's fare. */
  inTheMoney: boolean;
};

export type DeskQuote = {
  steps: DeskStep[];
  /** What the cover would pay if the hold settled at today's fare. */
  worth: number;
  /** What the cover sells for today, before the desk's cut. */
  market: number;
  /** What the desk pays now. */
  payout: number;
};

/**
 * What the desk pays for a customer's cover today. `fare` is today's real
 * cheapest fare; `departureDate` is the flight's date (YYYY-MM-DD), which sets
 * how much fares are expected to climb before the hold ends.
 */
export function deskQuote(
  hold: { expiryTs: number; sigma: number; direction: "up" | "down"; rungs: { strike: number }[] },
  held: number[],
  fare: number,
  departureDate: string,
  now = Math.floor(Date.now() / 1000),
): DeskQuote {
  const years = Math.max(hold.expiryTs - now, 0) / 86400 / 365;
  const departs = Date.parse(`${departureDate}T00:00:00Z`) / 1000;
  const drift = bookingCurveDrift((departs - now) / 86400, (departs - hold.expiryTs) / 86400);
  const steps = hold.rungs.map((r, i) => ({
    strike: r.strike,
    held: held[i] ?? 0,
    price: digital(fare, r.strike, hold.sigma, years, hold.direction, drift),
    inTheMoney: settlementSide(fare, r.strike, hold.direction) === "yes",
  }));
  const worth = steps.reduce((s, x) => (x.inTheMoney ? s + x.held : s), 0);
  const market = steps.reduce((s, x) => s + x.held * x.price, 0);
  return { steps, worth, market, payout: Math.floor(market * (1 - DESK_CUT) * 100) / 100 };
}

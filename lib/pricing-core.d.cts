export type Direction = "up" | "down";

export type LadderInput = {
  spot: number;
  sigma: number;
  /** Tenor in days. Years T = days / 365. */
  days: number;
  notional: number;
  /** Max adverse move covered, decimal (0.25 = 25%). */
  cap: number;
  rungCount: number;
  direction: Direction;
  /** Basis points of load on top of fair value. Default 2500. */
  loadBps?: number;
  /** pm-AMM takes 2% on the USDC leg of a buy. Default 0.02. */
  feeRate?: number;
  /** Expected log-rise of the price over the period. Default 0 (no trend). */
  drift?: number;
};

export type LadderRung = {
  index: number;
  strike: number;
  rungNotional: number;
  digital: number;
  cost: number;
};

export type Ladder = {
  spot: number;
  direction: Direction;
  step: number;
  rungNotional: number;
  rungs: LadderRung[];
  fairPremium: number;
  loadedPremium: number;
  quotedPremium: number;
  pctOfNotional: number;
  capPct: number;
  stepPct: number;
};

export type PayoutRow = {
  /** Adverse-signed move, decimal. "up": +0.015 = rose 1.5%; "down": -0.015 = fell 1.5%. */
  movePct: number;
  settlementPrice: number;
  rungsPaid: number;
  payout: number;
  trueLoss: number;
  /** payout - trueLoss. Always <= 0: pays in steps, stops at the cap. */
  gap: number;
};

export const DEFAULT_LOAD_BPS: number;
export const PM_AMM_FEE_RATE: number;
export const USDC_DECIMALS: number;

export function erf(x: number): number;
export function Phi(z: number): number;
export function d2(S: number, K: number, sigma: number, T: number, drift?: number): number;
export function digUp(S: number, K: number, sigma: number, T: number, drift?: number): number;
export function digDown(S: number, K: number, sigma: number, T: number, drift?: number): number;
export function digital(
  S: number,
  K: number,
  sigma: number,
  T: number,
  direction: Direction,
  drift?: number,
): number;
/** Expected log-rise between two points before departure, from the assumed booking curve. */
export function bookingCurveDrift(fromDaysOut: number, toDaysOut: number): number;
/** Annualised volatility of real `horizonDays` moves in a daily price series, or null. */
export function horizonSigma(prices: number[], horizonDays?: number): number | null;
export function strikeFor(spot: number, step: number, index: number, direction: Direction): number;
export function buildLadder(input: LadderInput): Ladder;
export function settlementSide(settlementPrice: number, strike: number, direction: Direction): "yes" | "no";
export function rungsPaid(settlementPrice: number, strikes: number[], direction: Direction): number;
export function payout(settlementPrice: number, strikes: number[], rungNotional: number, direction: Direction): number;
export function payoutTable(
  ladder: Pick<Ladder, "spot" | "direction" | "rungNotional" | "rungs" | "capPct" | "stepPct">,
  notional: number,
  movesPct?: number[],
): PayoutRow[];
export function payoutTableForTokens(
  spot: number,
  direction: Direction,
  rungs: Array<{ strike: number; tokens: number }>,
  capPct: number,
  stepPct: number,
  notional: number,
  movesPct?: number[],
): PayoutRow[];
export function sigmaMove(sigma: number, days: number): number;
export function capPlausibility(
  cap: number,
  sigma: number,
  days: number,
): { sigmas: number; sigmaMovePct: number; verdict: "sane" | "unreachable" | "too-tight" };
export function suggestCap(sigma: number, days: number, sigmas?: number): number;
export function clampBps(bps: number): number;
export function seedPriceBps(fairDigital: number, loadBps?: number): number;
export function realisedSigma(observations: number[], periodsPerYear: number, floorSigma: number): number;
export function toRaw(human: number): number;
export function toHuman(raw: number): number;

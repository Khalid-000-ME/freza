/**
 * Freza pricing engine — the single implementation.
 *
 * PURE FUNCTIONS ONLY. No network, no chain, no clock, no env.
 *
 * CJS on purpose: the keeper scripts run under raw Node (.cjs, because
 * @anchor-lang/core is CommonJS) and MUST price every ladder with exactly the
 * same code the Next.js app and the unit tests use. `lib/pricing.ts` is a
 * typed facade over this file, so the tested code is the keeper's code.
 *
 * Two lock directions exist and they are NOT symmetric in meaning:
 *   "up"   - the user is hurt when the price RISES (flight fares, SOL, equities).
 *   "down" - the user is hurt when the price FALLS. Freza's fare locks are all
 *            "up"; the engine stays general and both directions stay tested.
 * Get the sign wrong and every payout in the system silently inverts.
 */

const DEFAULT_LOAD_BPS = 2500;
const PM_AMM_FEE_RATE = 0.02;
const USDC_DECIMALS = 6;
const SCALE = 1_000_000;

/** Abramowitz & Stegun 7.1.26. Max abs error ~1.5e-7; our tolerance is 1e-6. */
function erf(x) {
  const sign = x >= 0 ? 1 : -1;
  const z = Math.abs(x);
  const p = 0.3275911;
  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;
  const t = 1 / (1 + p * z);
  const y = 1 - ((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t * Math.exp(-z * z);
  return sign * y;
}

/** Standard normal CDF. */
function Phi(z) {
  return 0.5 * (1 + erf(z / Math.SQRT2));
}

/**
 * d2 = ( ln(S/K) + drift - 0.5 sigma^2 T ) / ( sigma sqrt(T) )
 *
 * `drift` is the expected log-rise of the fare over the period: the fare's
 * average is expected to end at S * e^drift. Zero (the default) is the
 * no-trend model every PRD test vector was computed under.
 */
function d2(S, K, sigma, T, drift = 0) {
  return (Math.log(S / K) + drift - 0.5 * sigma * sigma * T) / (sigma * Math.sqrt(T));
}

/** P(S_T > K) under the lognormal, with an optional expected log-rise. */
function digUp(S, K, sigma, T, drift = 0) {
  if (T <= 0) return S > K ? 1 : 0;
  return Phi(d2(S, K, sigma, T, drift));
}

/**
 * P(S_T < K). Computed as Phi(-d2), NOT as 1 - digUp.
 *
 * Our `erf` is exactly odd, so the two are the same number mathematically, but
 * they are not the same floating-point expression and so are not bit-identical:
 * `Phi(-z)` evaluates 0.5*(1 - erf) while `1 - Phi(z)` evaluates 1 - 0.5*(1 + erf),
 * which rounds differently (up to ~0.25 ulp) and loses low bits to cancellation
 * deep in the tail, where erf approaches 1. `Phi(-z)` is the better-conditioned
 * form, so it is the one we ship, and the complement identity is asserted to
 * within a few ulps (measured: <= 0.25 ulp) rather than exactly.
 */
function digDown(S, K, sigma, T, drift = 0) {
  if (T <= 0) return S < K ? 1 : 0;
  return Phi(-d2(S, K, sigma, T, drift));
}

function digital(S, K, sigma, T, direction, drift = 0) {
  return direction === "up" ? digUp(S, K, sigma, T, drift) : digDown(S, K, sigma, T, drift);
}

/**
 * How much fares are expected to rise as departure nears — the booking curve.
 *
 * Published evidence: fares are roughly flat from about 90 to 21 days before
 * departure, then climb in steps at the 21, 14, 7 and 3-day advance-purchase
 * fences, and can nearly double over the last three weeks (Hopper, 2025; an
 * NBER study finds fares flat 90-21 days out; a COVID-era study finds fares
 * bought in the last two days ~97% above those bought 21-60 days out).
 *
 * This is an ASSUMED average curve from that literature, not something
 * measured on our routes: a log-rise of ln(2) ~ 0.69 over the final 21 days,
 * split across the fences, and none before 21 days out.
 * Returns daily log-rise rates, as [fromDaysOut, toDaysOut, ratePerDay].
 */
const BOOKING_CURVE = [
  [21, 14, 0.15 / 7],
  [14, 7, 0.15 / 7],
  [7, 3, 0.17 / 4],
  [3, 0, 0.22 / 3],
];

/**
 * Expected log-rise of the fare between `fromDaysOut` and `toDaysOut` days
 * before departure (from > to). Zero for any window that ends 21+ days out.
 */
function bookingCurveDrift(fromDaysOut, toDaysOut) {
  let total = 0;
  for (const [hi, lo, rate] of BOOKING_CURVE) {
    const overlap = Math.min(fromDaysOut, hi) - Math.max(toDaysOut, lo);
    if (overlap > 0) total += overlap * rate;
  }
  return total;
}

/**
 * Volatility measured at the horizon a hold actually covers.
 *
 * Fares jump and partly snap back, so day-to-day changes overstate how far a
 * fare moves over two weeks. This measures the spread of real `horizonDays`
 * moves in a daily price history and annualises it. Returns null when the
 * history is too short to say anything.
 */
function horizonSigma(prices, horizonDays = 14) {
  if (!Array.isArray(prices) || prices.length < horizonDays + 8) return null;
  const moves = [];
  for (let i = 0; i + horizonDays < prices.length; i++) {
    if (!(prices[i] > 0) || !(prices[i + horizonDays] > 0)) return null;
    moves.push(Math.log(prices[i + horizonDays] / prices[i]));
  }
  const mean = moves.reduce((a, b) => a + b, 0) / moves.length;
  const variance = moves.reduce((a, b) => a + (b - mean) ** 2, 0) / (moves.length - 1);
  return Math.sqrt(variance) / Math.sqrt(horizonDays / 365);
}

/**
 * Strike ladder, midpoint rule.
 *   up:   strike[i] = S * (1 + step*(i + 0.5))
 *   down: strike[i] = S * (1 - step*(i + 0.5))
 *
 * The `+ 0.5` is mandatory: midpoint rungs make the ladder an unbiased
 * replication of the loss. Edge rungs overpay by half a step.
 */
function strikeFor(spot, step, index, direction) {
  const offset = step * (index + 0.5);
  return direction === "up" ? spot * (1 + offset) : spot * (1 - offset);
}

function buildLadder(input) {
  const {
    spot,
    sigma,
    days,
    notional,
    cap,
    rungCount,
    direction,
    loadBps = DEFAULT_LOAD_BPS,
    feeRate = PM_AMM_FEE_RATE,
    drift = 0,
  } = input;

  if (!(spot > 0)) throw new Error("spot must be > 0");
  if (!(sigma > 0)) throw new Error("sigma must be > 0");
  if (!(notional > 0)) throw new Error("notional must be > 0");
  if (!(cap > 0 && cap < 1)) throw new Error("cap must be in (0, 1)");
  if (!Number.isInteger(rungCount) || rungCount < 1) {
    throw new Error("rungCount must be a positive integer");
  }
  if (!(days >= 0)) throw new Error("days must be >= 0");
  if (direction !== "up" && direction !== "down") throw new Error(`bad direction: ${direction}`);

  const T = days / 365;
  const step = cap / rungCount;
  const rungNotional = notional * step;

  const rungs = [];
  let fairPremium = 0;
  for (let i = 0; i < rungCount; i++) {
    const strike = strikeFor(spot, step, i, direction);
    const dg = digital(spot, strike, sigma, T, direction, drift);
    const cost = rungNotional * dg;
    fairPremium += cost;
    rungs.push({ index: i, strike, rungNotional, digital: dg, cost });
  }

  const loadedPremium = fairPremium * (1 + loadBps / 10_000);
  const quotedPremium = loadedPremium * (1 + feeRate);

  return {
    spot,
    direction,
    step,
    rungNotional,
    rungs,
    fairPremium,
    loadedPremium,
    quotedPremium,
    pctOfNotional: quotedPremium / notional,
    capPct: cap,
    stepPct: step,
  };
}

/** The single most dangerous comparison in the system. Tested in isolation. */
function settlementSide(settlementPrice, strike, direction) {
  const hit = direction === "up" ? settlementPrice > strike : settlementPrice < strike;
  return hit ? "yes" : "no";
}

function rungsPaid(settlementPrice, strikes, direction) {
  return strikes.filter((k) => settlementSide(settlementPrice, k, direction) === "yes").length;
}

function payout(settlementPrice, strikes, rungNotional, direction) {
  return rungsPaid(settlementPrice, strikes, direction) * rungNotional;
}

/**
 * The table that must appear on the buy screen. The lock pays in steps and
 * stops at the cap; undisclosed basis risk is the fastest way to lose trust.
 */
function payoutTable(ladder, notional, movesPct) {
  const strikes = ladder.rungs.map((r) => r.strike);
  const n = ladder.rungs.length;
  const step = ladder.stepPct;
  const defaults = [0];
  for (let i = 0; i < n; i++) defaults.push(step * (i + 0.5));
  defaults.push(ladder.capPct * 1.5);

  const moves = movesPct || defaults;
  return moves.map((m) => {
    const magnitude = Math.abs(m);
    const signed = ladder.direction === "up" ? magnitude : -magnitude;
    const settlementPrice = ladder.spot * (1 + signed);
    const paid = rungsPaid(settlementPrice, strikes, ladder.direction);
    const pay = paid * ladder.rungNotional;
    const trueLoss = notional * magnitude;
    return { movePct: signed, settlementPrice, rungsPaid: paid, payout: pay, trueLoss, gap: pay - trueLoss };
  });
}

/**
 * The payout table when the rungs hold DIFFERENT amounts of cover.
 *
 * A pm-AMM buy has price impact, so a rung can end up holding fewer YES
 * tokens than the ladder intended. Each YES token pays 1 unit of collateral
 * if that rung wins, so the honest payout is the sum of the tokens actually
 * held on the rungs that hit — not the notional the user asked for.
 *
 * @param rungs [{ strike, tokens }]
 */
/** One standard deviation of the price over `days`, as a fraction of spot. */
function sigmaMove(sigma, days) {
  return sigma * Math.sqrt(days / 365);
}

/**
 * Is this cap in proportion to what the price can actually do in the time?
 *
 * A cap far outside the plausible move makes a lock that can never pay: SOL at
 * sigma 0.70 over seven minutes moves 0.26% at one sigma, so a 20% cap sits 78
 * sigma away and the premium rounds to zero. A cap inside one sigma has the
 * opposite problem — it pays in full almost every time, so the premium
 * approaches the cap and there is nothing worth selling.
 *
 * Returns the distance in sigmas and a verdict. Callers warn; they never
 * silently rewrite the config.
 */
function capPlausibility(cap, sigma, days) {
  const sd = sigmaMove(sigma, days);
  const sigmas = sd > 0 ? cap / sd : Infinity;
  let verdict = "sane";
  if (sigmas > 12) verdict = "unreachable";
  else if (sigmas < 0.75) verdict = "too-tight";
  return { sigmas, sigmaMovePct: sd, verdict };
}

/** A cap worth using for a given vol and tenor: `sigmas` standard deviations. */
function suggestCap(sigma, days, sigmas = 3) {
  const raw = sigmas * sigmaMove(sigma, days);
  /* Round to two significant figures, so it reads like a number a human picked. */
  const mag = Math.pow(10, Math.floor(Math.log10(raw)) - 1);
  return Math.max(Math.round(raw / mag) * mag, 0.001);
}

function payoutTableForTokens(spot, direction, rungs, capPct, stepPct, notional, movesPct) {
  const defaults = [0];
  for (let i = 0; i < rungs.length; i++) defaults.push(stepPct * (i + 0.5));
  defaults.push(capPct * 1.5);
  const moves = movesPct || defaults;

  return moves.map((m) => {
    const magnitude = Math.abs(m);
    const signed = direction === "up" ? magnitude : -magnitude;
    const settlementPrice = spot * (1 + signed);
    const hit = rungs.filter((r) => settlementSide(settlementPrice, r.strike, direction) === "yes");
    const pay = hit.reduce((n, r) => n + r.tokens, 0);
    const trueLoss = notional * magnitude;
    return {
      movePct: signed,
      settlementPrice,
      rungsPaid: hit.length,
      payout: pay,
      trueLoss,
      gap: pay - trueLoss,
    };
  });
}

function clampBps(bps) {
  if (!Number.isFinite(bps)) throw new Error("bps must be finite");
  return Math.min(9900, Math.max(100, Math.round(bps)));
}

/** initialPriceBps for a rung's seed price. On-chain bound is [100, 9900]. */
function seedPriceBps(fairDigital, loadBps = DEFAULT_LOAD_BPS) {
  const loaded = fairDigital * (1 + loadBps / 10_000);
  return clampBps(Math.round(loaded * 10_000));
}

/**
 * Phase 1.5 - realised vol from log returns, FLOORED at the configured value
 * so a quiet window can never underprice a lock.
 */
function realisedSigma(observations, periodsPerYear, floorSigma) {
  if (observations.length < 3) return floorSigma;
  const rets = [];
  for (let i = 1; i < observations.length; i++) {
    const prev = observations[i - 1];
    const cur = observations[i];
    if (!(prev > 0) || !(cur > 0)) return floorSigma;
    rets.push(Math.log(cur / prev));
  }
  const mean = rets.reduce((a, b) => a + b, 0) / rets.length;
  const variance = rets.reduce((a, b) => a + (b - mean) ** 2, 0) / (rets.length - 1);
  return Math.max(Math.sqrt(variance) * Math.sqrt(periodsPerYear), floorSigma);
}

/* ---------------- 6-decimal unit helpers (the units trap) ---------------- */

/** Human USDC -> raw 6-dp integer. */
function toRaw(human) {
  if (!Number.isFinite(human)) throw new Error("toRaw: not finite");
  return Math.floor(human * SCALE + 1e-6);
}

function toHuman(raw) {
  if (!Number.isFinite(raw)) throw new Error("toHuman: not finite");
  return raw / SCALE;
}

module.exports = {
  DEFAULT_LOAD_BPS,
  PM_AMM_FEE_RATE,
  USDC_DECIMALS,
  erf,
  Phi,
  d2,
  digUp,
  digDown,
  digital,
  bookingCurveDrift,
  horizonSigma,
  strikeFor,
  buildLadder,
  settlementSide,
  rungsPaid,
  payout,
  payoutTable,
  payoutTableForTokens,
  sigmaMove,
  capPlausibility,
  suggestCap,
  clampBps,
  seedPriceBps,
  realisedSigma,
  toRaw,
  toHuman,
};

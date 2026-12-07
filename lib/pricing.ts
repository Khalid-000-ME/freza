/**
 * Typed facade over lib/pricing-core.cjs.
 *
 * The implementation lives in the .cjs file so the keeper scripts (raw Node,
 * CommonJS) and the Next.js app share one copy of the maths. Import pricing
 * from HERE in TypeScript; import "../lib/pricing-core.cjs" in keeper/*.cjs.
 */
export {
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
} from "./pricing-core.cjs";

export type {
  Direction,
  Ladder,
  LadderInput,
  LadderRung,
  PayoutRow,
} from "./pricing-core.cjs";

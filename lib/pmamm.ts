/**
 * pm-AMM SDK wrapper.
 *
 * Verified against https://pm-amm-devnet.vercel.app/llms.txt on 2026-11-30.
 *
 * THE UNITS TRAP (§6.2): `send.swap` and `send.redeemPair` take RAW 6-dp
 * integers; every other `send.*` takes HUMAN numbers. `ix.*` builders take raw
 * for everything. Cross every boundary through toRaw/toHuman — never inline a
 * literal 1e6.
 *
 * THE FEE TRAP (§6.3): 2% on the USDC leg of buys and sells, YES<->NO free.
 * `estimateSwapOutput` is fee-unaware, so size minOutput off 0.98 * amountIn.
 */
import { AnchorProvider } from "@anchor-lang/core";
import { PmAmmClient, type MarketAccount } from "@pm-amm/sdk";
import { estimateSwapOutput, i80f48ToNumber, priceFromReserves } from "@pm-amm/sdk/math";
import { Connection, PublicKey } from "@solana/web3.js";
import { CONFIG, assertDevnet } from "@/config";
import { toHuman, toRaw } from "@/lib/pricing";

export const PROGRAM_ID = new PublicKey(CONFIG.pmAmmProgramId);
export const USDC_MINT = new PublicKey(CONFIG.usdcMint);
/** Current Market account size — pass to fetchAllMarkets to skip ~46 expired legacy test markets. */
export const MARKET_DATA_SIZE = 443;
export const SWAP_FEE_RATE = 0.02;
export const CU_HEAVY = 1_400_000;

export function connection(): Connection {
  assertDevnet();
  return new Connection(CONFIG.rpcUrl, "confirmed");
}

export function readOnlyClient(): PmAmmClient {
  return PmAmmClient.readOnly(connection(), PROGRAM_ID, USDC_MINT);
}

export function clientFromProvider(provider: AnchorProvider): PmAmmClient {
  assertDevnet();
  return PmAmmClient.fromProvider(provider, PROGRAM_ID, USDC_MINT);
}

/** §6.5 — current curve price of a rung, 0..1. */
export function marketPrice(
  market: MarketAccount,
  nowSecs: number = Math.floor(Date.now() / 1000),
): number {
  const lEff = i80f48ToNumber(market.lZero) * Math.sqrt(Math.max(market.endTs.toNumber() - nowSecs, 1));
  return priceFromReserves(i80f48ToNumber(market.reserveYes), i80f48ToNumber(market.reserveNo), lEff);
}

export function effectiveL(
  market: Pick<MarketAccount, "lZero" | "endTs">,
  nowSecs: number = Math.floor(Date.now() / 1000),
): number {
  return i80f48ToNumber(market.lZero) * Math.sqrt(Math.max(market.endTs.toNumber() - nowSecs, 1));
}

/**
 * What a rung costs and what it should deliver.
 *
 * Sizing is done off `priceFromReserves`, NOT `estimateSwapOutput`. Measured
 * on devnet: the curve price tracked the realised fill closely (quoted
 * 43.32%, realised 45.65% for a 4 mUSDC order against a 60 mUSDC pool — about
 * 5% of impact), while `estimateSwapOutput` returned ~9.5 tokens for a
 * near-zero input on a traded market, so its absolute scale cannot be relied
 * on for either sizing or a slippage bound.
 *
 * `IMPACT_ALLOWANCE` is the depth-driven shortfall we expect to absorb. It is
 * deliberately generous: a rejected buy costs the user a retry, while a
 * `minOutput` set too tight fails on chain with SlippageExceeded even when
 * nothing moved.
 */
export const SWAP_FEE_RATE_INV = 1 - SWAP_FEE_RATE;
export const IMPACT_ALLOWANCE = 0.12;

export function sizeRung(
  market: MarketAccount,
  targetTokens: number,
  nowSecs: number = Math.floor(Date.now() / 1000),
): {
  amountInRaw: number;
  minOutRaw: number;
  usdcInHuman: number;
  curvePrice: number;
  /** Cover we expect to land, allowing for price impact. */
  tokensExpected: number;
} {
  const curvePrice = marketPrice(market, nowSecs);
  const usdcInHuman = (targetTokens * curvePrice) / SWAP_FEE_RATE_INV;
  const tokensExpected = targetTokens * (1 - IMPACT_ALLOWANCE);
  return {
    amountInRaw: toRaw(usdcInHuman),
    minOutRaw: Math.max(1, toRaw(tokensExpected)),
    usdcInHuman,
    curvePrice,
    tokensExpected,
  };
}

/**
 * minOutput for a USDC->YES buy, fee-aware, with explicit slippage tolerance.
 * `usdcInHuman` is what the user pays; only 0.98 of it reaches the curve.
 */
export function sizeMinOut(
  market: MarketAccount,
  usdcInHuman: number,
  slippage = IMPACT_ALLOWANCE,
  nowSecs: number = Math.floor(Date.now() / 1000),
): { amountInRaw: number; minOutRaw: number; estTokens: number; priceAfter: number } {
  const lEff = effectiveL(market, nowSecs);
  const amountInRaw = toRaw(usdcInHuman);
  const { output, priceAfter } = estimateSwapOutput(
    i80f48ToNumber(market.reserveYes),
    i80f48ToNumber(market.reserveNo),
    lEff,
    amountInRaw * (1 - SWAP_FEE_RATE),
    "yes",
  );
  return {
    amountInRaw,
    minOutRaw: Math.max(1, Math.floor(output * (1 - slippage))),
    estTokens: output,
    priceAfter,
  };
}

export { marketName, truncateName, utf8Length } from "./names";

export { estimateSwapOutput, i80f48ToNumber, priceFromReserves };

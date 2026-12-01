import type { Connection, PublicKey, TransactionInstruction } from "@solana/web3.js";

export type BuyRung = {
  index: number;
  market: string;
  yesMint: string;
  usdcIn: number;
  amountInRaw: number;
  minOut: number;
};

export type BuyGroup = {
  /** "1 of 2" — shown to the user while a split buy lands. */
  label: string;
  rungIndexes: number[];
  instructions: TransactionInstruction[];
  /** Measured serialised size, bytes. */
  sizeBytes: number;
};

export type BuyPlan = {
  transactions: number;
  maxRungsPerTx: number;
  estimatedCu: number;
  sizes: number[];
  ownerKey: PublicKey;
  mint: PublicKey;
};

export const CU_PER_SWAP: number;
export const CU_BASE: number;
export const CU_MAX: number;
export const MAX_TX_BYTES: number;

export function serializedSize(
  instructions: TransactionInstruction[],
  payer: PublicKey,
): number;

export function buildBuyGroups(
  client: unknown,
  owner: string | PublicKey,
  rungs: BuyRung[],
  collateralMint: string | PublicKey,
): Promise<{ groups: BuyGroup[]; plan: BuyPlan }>;

export function simulateGroup(
  connection: Connection,
  payer: string | PublicKey,
  instructions: TransactionInstruction[],
): Promise<{ unitsConsumed: number | null; err: unknown; logs: string[] }>;

export const IMPACT_ALLOWANCE: number;

/** Price a rung off the curve and set a minOutput the chain will accept. */
export function sizeRung(
  market: import("@pm-amm/sdk").MarketAccount,
  targetTokens: number,
  nowSecs?: number,
  allowance?: number,
): {
  amountInRaw: number;
  minOutRaw: number;
  usdcInHuman: number;
  curvePrice: number;
  tokensExpected: number;
};

export type SizedRung = {
  index: number;
  /** The minOutput allowance the chain actually accepted. */
  allowance: number;
  usdcIn: number;
  curvePrice: number;
  floorTokens: number;
  unitsConsumed: number | null;
};

/** Size and simulate each rung, relaxing the floor only as far as required. */
export function sizeAndSimulate(
  client: unknown,
  connection: Connection,
  owner: string | PublicKey,
  specs: Array<{ index: number; market: string; yesMint: string; targetTokens: number }>,
  collateralMint: string | PublicKey,
  allowances?: number[],
): Promise<{ groups: BuyGroup[]; sized: SizedRung[] }>;

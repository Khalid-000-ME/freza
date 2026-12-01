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

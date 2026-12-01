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
  label: string;
  rungIndexes: number[];
  instructions: TransactionInstruction[];
};

export const CU_PER_SWAP: number;
export const CU_BASE: number;
export const CU_MAX: number;

export function planBuy(
  client: unknown,
  owner: string | PublicKey,
  rungs: BuyRung[],
  collateralMint: string | PublicKey,
): {
  estimatedCu: number;
  maxRungsPerTx: number;
  chunks: BuyRung[][];
  ownerKey: PublicKey;
  mint: PublicKey;
};

export function buildBuyGroups(
  client: unknown,
  owner: string | PublicKey,
  rungs: BuyRung[],
  collateralMint: string | PublicKey,
): Promise<{ groups: BuyGroup[]; plan: ReturnType<typeof planBuy> }>;

export function simulateGroup(
  connection: Connection,
  payer: string | PublicKey,
  instructions: TransactionInstruction[],
): Promise<{ unitsConsumed: number | null; err: unknown; logs: string[] }>;

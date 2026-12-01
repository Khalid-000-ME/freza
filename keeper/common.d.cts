import type { AnchorProvider } from "@anchor-lang/core";
import type { PmAmmClient } from "@pm-amm/sdk";
import type { Connection, Keypair } from "@solana/web3.js";
import type { LockProduct } from "../lib/products";
import type { Observation } from "../lib/sources";

export const ROOT: string;
export const DATA: string;
export const PRODUCTS_PATH: string;
export const RESOLUTION_LOG_PATH: string;
export const STATS_PATH: string;
export const ATTESTATION_DIR: string;

export { CONFIG } from "../config/runtime.cjs";

export function loadKeeper(): Keypair;

export function makeClient(): {
  connection: Connection;
  keypair: Keypair;
  provider: AnchorProvider;
  client: PmAmmClient;
};

export function readJson<T>(file: string, fallback: T): T;
export function writeJson(file: string, value: unknown): void;
export function loadProducts(): LockProduct[];
export function saveProducts(products: LockProduct[]): void;
export function appendResolutionLog(entry: Record<string, unknown>): void;

/** Reads Hermes. Pass `atTs` for the benchmark price at a specific second. */
export function pythSpot(feedId: string, atTs?: number): Promise<Observation>;

/** Spot (or settlement, with `atTs`) from whichever source the asset names. */
export function spotFor(asset: { id: string; source: unknown }, atTs?: number): Promise<Observation>;

/** The refuse-to-resolve guards, keeper-side. */
export function checkObservation(
  obs: Observation,
  expectedTs?: number,
): { ok: true } | { ok: false; reason: string };

export function arg(name: string, fallback?: string | boolean): string | boolean | undefined;
export function log(...a: unknown[]): void;
export function b58encode(bytes: Uint8Array): string;

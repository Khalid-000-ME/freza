import { promises as fs } from "node:fs";
import path from "node:path";
import { z } from "zod";
import type { Direction } from "@/lib/pricing";
import type { Observation, SourceKind } from "@/lib/sources";

export const PRODUCTS_PATH = path.join(process.cwd(), "data", "products.json");

const ObservationSchema = z.object({
  price: z.number(),
  conf: z.number(),
  publishTime: z.number(),
  sourceKind: z.enum(["attested", "simulated"]),
  query: z.record(z.union([z.string(), z.number()])).optional(),
  evidence: z.string().optional(),
  signature: z.string().optional(),
  label: z.string().optional(),
  /** Each source's reading behind a median settlement. */
  sources: z.array(z.object({ source: z.string(), price: z.number(), publishTime: z.number() })).optional(),
  spread: z.number().optional(),
});

export const RungSchema = z.object({
  index: z.number().int().nonnegative(),
  strike: z.number().positive(),
  market: z.string().min(32),
  marketId: z.number().int().nonnegative(),
  yesMint: z.string().min(32),
  noMint: z.string().min(32),
  seededPriceBps: z.number().int().min(100).max(9900),
  fairDigitalAtCreation: z.number().min(0).max(1),
  createTx: z.string().optional(),
});

export const LockProductSchema = z.object({
  id: z.string().min(1),
  assetId: z.string().min(1),
  class: z.enum(["fare"]),
  direction: z.enum(["up", "down"]),
  label: z.string().min(1),
  sourceKind: z.enum(["attested", "simulated"]),
  priceCurrency: z.string(),
  tenorDays: z.number().positive(),
  createdTs: z.number().int(),
  expiryTs: z.number().int(),
  spotAtCreation: z.number().positive(),
  spotObservation: ObservationSchema,
  sigma: z.number().positive(),
  cap: z.number().positive(),
  rungCount: z.number().int().positive(),
  rungs: z.array(RungSchema),
  status: z.enum(["open", "expired", "resolved", "refunding", "refunded"]),
  /** Why holders were refunded instead of settled (no valid fare reading). */
  refundReason: z.string().optional(),
  refunds: z
    .array(z.object({ key: z.string(), rung: z.number().int(), holder: z.string(), amount: z.number(), tx: z.string().nullable() }))
    .optional(),
  /** No longer sold (e.g. priced on an outdated model). Existing holds still settle. */
  retired: z.boolean().optional(),
  retiredReason: z.string().optional(),
  settlement: ObservationSchema.optional(),
  resolutionLog: z
    .array(
      z.object({
        rung: z.number().int(),
        obs: ObservationSchema.optional(),
        side: z.enum(["yes", "no"]),
        refunded: z.boolean().optional(),
        tx: z.string(),
      }),
    )
    .optional(),
});

export type LockProduct = z.infer<typeof LockProductSchema>;

export type ProductFile = { updatedTs: number; products: LockProduct[] };

export async function loadProducts(): Promise<LockProduct[]> {
  let text: string;
  try {
    text = await fs.readFile(PRODUCTS_PATH, "utf8");
  } catch {
    return [];
  }
  const parsed = z.object({ updatedTs: z.number(), products: z.array(LockProductSchema) }).parse(JSON.parse(text));
  return parsed.products;
}

export async function saveProducts(products: LockProduct[]): Promise<void> {
  const file: ProductFile = { updatedTs: Math.floor(Date.now() / 1000), products };
  await fs.mkdir(path.dirname(PRODUCTS_PATH), { recursive: true });
  await fs.writeFile(PRODUCTS_PATH, JSON.stringify(file, null, 2) + "\n");
}

export async function getProduct(id: string): Promise<LockProduct | undefined> {
  return (await loadProducts()).find((p) => p.id === id);
}

export function productStatusNow(p: LockProduct, nowSecs = Math.floor(Date.now() / 1000)) {
  if (p.status === "resolved") return "resolved" as const;
  if (p.status === "refunding" || p.status === "refunded") return p.status;
  return p.expiryTs <= nowSecs ? ("expired" as const) : ("open" as const);
}

/** Open AND still on sale. A retired product keeps settling but sells no new holds. */
export function onSale(p: LockProduct, nowSecs = Math.floor(Date.now() / 1000)) {
  return !p.retired && productStatusNow(p, nowSecs) === "open";
}

/** "fare-lhr-jfk-eco-14d-2026-12-22" */
export function productId(assetId: string, tenorDays: number, createdTs: number): string {
  const day = new Date(createdTs * 1000).toISOString().slice(0, 10);
  return `${assetId}-${tenorDays}d-${day}`;
}

export type { Direction, Observation, SourceKind };

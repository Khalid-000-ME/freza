import { CONFIG } from "@/config";

export type SourceKind = "pyth" | "attested" | "api" | "simulated";

export type Observation = {
  price: number;
  /** Confidence half-width, same units as price. */
  conf: number;
  /** Unix seconds. */
  publishTime: number;
  sourceKind: SourceKind;
  /** attested: the exact query that produced this number. */
  query?: Record<string, string | number>;
  /** attested: sha256 of the raw payload archived under data/attestations/. */
  evidence?: string;
  /** attested: keeper signature over the canonical observation. */
  signature?: string;
  /** Human label for the UI badge. */
  label?: string;
};

export interface PriceSource {
  readonly kind: SourceKind;
  getSpot(assetId: string): Promise<Observation>;
  getSettlement(assetId: string, atTs: number): Promise<Observation>;
}

export class ObservationRejected extends Error {
  constructor(public readonly reason: string) {
    super(`Observation rejected: ${reason}`);
  }
}

/**
 * §7.4 — refuse to resolve on a bad observation. Resolving a user's lock off a
 * garbage print is the worst thing this system can do.
 *
 * @param expectedTs the timestamp the observation is supposed to describe
 *                   (expiry for settlement). Pass undefined for a spot read.
 */
export function checkObservation(
  obs: Observation,
  expectedTs?: number,
  opts: { maxConfPct?: number; maxLagSecs?: number } = {},
): { ok: true } | { ok: false; reason: string } {
  const maxConfPct = opts.maxConfPct ?? CONFIG.maxConfPct;
  const maxLagSecs = opts.maxLagSecs ?? CONFIG.maxLagSecs;

  if (!Number.isFinite(obs.price) || obs.price <= 0) {
    return { ok: false, reason: `non-positive or non-finite price (${obs.price})` };
  }
  if (!Number.isFinite(obs.conf) || obs.conf < 0) {
    return { ok: false, reason: `invalid confidence (${obs.conf})` };
  }
  /**
   * A public REST API publishes no confidence interval, so this guard cannot
   * run for it — the staleness guard below is the only one that applies. Pyth
   * does publish one, and a zero there would mean a broken read.
   */
  if (!(obs.sourceKind === "api" && obs.conf === 0)) {
    const confPct = obs.conf / obs.price;
    if (confPct > maxConfPct) {
      return {
        ok: false,
        reason: `confidence too wide: ${(confPct * 100).toFixed(4)}% > ${(maxConfPct * 100).toFixed(4)}%`,
      };
    }
  }
  if (expectedTs !== undefined) {
    const lag = Math.abs(obs.publishTime - expectedTs);
    if (lag > maxLagSecs) {
      return { ok: false, reason: `stale observation: |publishTime - expiry| = ${lag}s > ${maxLagSecs}s` };
    }
  }
  if (obs.sourceKind === "attested" && !obs.evidence) {
    return { ok: false, reason: "attested observation carries no evidence hash" };
  }
  return { ok: true };
}

export function requireGoodObservation(obs: Observation, expectedTs?: number): Observation {
  const r = checkObservation(obs, expectedTs);
  if (!r.ok) throw new ObservationRejected(r.reason);
  return obs;
}

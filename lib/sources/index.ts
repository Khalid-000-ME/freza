import { CONFIG } from "@/config";

/**
 * Where a price came from. A fare has no public oracle, so every live
 * observation is `attested`: read from a pinned fare query, signed by the
 * keeper, with the raw evidence published. `simulated` exists only for offline
 * UI work and is labelled as such everywhere it appears.
 *
 * The interface stays general on purpose: the path to production is a median
 * across several fare sources, each one a PriceSource.
 */
export type SourceKind = "attested" | "simulated";

export type Observation = {
  price: number;
  /** Half-width of the price's uncertainty, same units. A fare is not one number. */
  conf: number;
  /** Unix seconds. */
  publishTime: number;
  sourceKind: SourceKind;
  /** The exact query that produced this number. */
  query?: Record<string, string | number>;
  /** sha256 of the raw payload archived under data/attestations/. */
  evidence?: string;
  /** Keeper signature over the canonical observation. */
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
 * Refuse to settle on a bad observation. Settling a lock off a garbage print is
 * the worst thing this system can do.
 *
 * @param expectedTs the moment the observation should describe (expiry, for a
 *                   settlement). Omit for a spot read.
 */
export function checkObservation(
  obs: Observation,
  expectedTs?: number,
  opts: { maxConfPct?: number; maxLagSecs?: number } = {},
): { ok: true } | { ok: false; reason: string } {
  const maxConfPct = opts.maxConfPct ?? CONFIG.maxConfPct;
  /* A person attests a fare and cannot hit an arbitrary second, so attested
     observations get the wider window around the fixed 12:00 UTC expiry. */
  const maxLagSecs =
    opts.maxLagSecs ??
    (obs.sourceKind === "attested" ? CONFIG.maxAttestedLagSecs : CONFIG.maxLagSecs);

  if (!Number.isFinite(obs.price) || obs.price <= 0) {
    return { ok: false, reason: `non-positive or non-finite price (${obs.price})` };
  }
  if (!Number.isFinite(obs.conf) || obs.conf < 0) {
    return { ok: false, reason: `invalid confidence (${obs.conf})` };
  }
  const confPct = obs.conf / obs.price;
  if (confPct > maxConfPct) {
    return {
      ok: false,
      reason: `confidence too wide: ${(confPct * 100).toFixed(4)}% > ${(maxConfPct * 100).toFixed(4)}%`,
    };
  }
  if (expectedTs !== undefined) {
    const lag = Math.abs(obs.publishTime - expectedTs);
    if (lag > maxLagSecs) {
      return {
        ok: false,
        reason: `stale observation: |publishTime - expiry| = ${lag}s > ${maxLagSecs}s`,
      };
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

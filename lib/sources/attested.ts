import { promises as fs } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { feedOf, requireAsset } from "@/config/assets";
import {
  rawPayloadBytes as _rawBytes,
  sha256Hex as _sha256,
  verifyAttestationSignature as _verifySig,
} from "@/lib/canonical.cjs";
import type { Observation, PriceSource } from "./index";

/**
 * AttestedSource — flight fares.
 *
 * THIS IS TRUSTED-OPERATOR RESOLUTION. Say so everywhere: UI, README, and out
 * loud in the demo. Fares have no public oracle, so we sign our own
 * observations and publish the raw evidence so anyone can check our work.
 * Productionising it needs a multi-source median and a dispute window.
 */

export const ATTESTATION_DIR = path.join(process.cwd(), "data", "attestations");

export const AttestationSchema = z.object({
  assetId: z.string().min(1),
  price: z.number().finite().positive(),
  conf: z.number().finite().nonnegative(),
  publishTime: z.number().int().positive(),
  currency: z.string().min(1),
  query: z.record(z.union([z.string(), z.number()])),
  /** sha256 of the raw payload, hex. */
  evidence: z.string().regex(/^[0-9a-f]{64}$/),
  /** ed25519 signature (base58) over canonicalPayload(...). */
  signature: z.string().min(1),
  attestor: z.string().min(1),
  /** The untouched upstream response (or the operator's manual record). */
  raw: z.unknown(),
  adapter: z.string().min(1),
});

export type Attestation = z.infer<typeof AttestationSchema>;

export {
  sha256Hex,
  rawPayloadBytes,
  canonicalPayload,
  verifyAttestationSignature,
} from "@/lib/canonical.cjs";

/**
 * Validate the schema, that the evidence hash matches the archived raw payload,
 * AND that the keeper's signature verifies. All three, or we do not use it.
 */
export function validateAttestation(
  input: unknown,
): { ok: true; value: Attestation } | { ok: false; reason: string } {
  const parsed = AttestationSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, reason: `schema: ${parsed.error.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; ")}` };
  }
  const a = parsed.data;
  const actual = _sha256(_rawBytes(a.raw));
  if (actual !== a.evidence) {
    return { ok: false, reason: `evidence hash mismatch: archive hashes to ${actual}, attestation claims ${a.evidence}` };
  }
  const sig = _verifySig(a);
  if (!sig.ok) return { ok: false, reason: sig.reason };
  return { ok: true, value: a };
}

export function toObservation(a: Attestation): Observation {
  return {
    price: a.price,
    conf: a.conf,
    publishTime: a.publishTime,
    sourceKind: "attested",
    query: a.query,
    evidence: a.evidence,
    signature: a.signature,
    label: `attested · ${a.adapter}`,
  };
}

async function listAttestations(assetId: string): Promise<string[]> {
  const dir = path.join(ATTESTATION_DIR, feedOf(requireAsset(assetId)));
  try {
    const files = await fs.readdir(dir);
    return files.filter((f) => f.endsWith(".json")).sort();
  } catch {
    return [];
  }
}

async function readAttestation(assetId: string, file: string): Promise<Attestation> {
  const full = path.join(ATTESTATION_DIR, feedOf(requireAsset(assetId)), file);
  const json = JSON.parse(await fs.readFile(full, "utf8"));
  const v = validateAttestation(json);
  if (!v.ok) throw new Error(`Bad attestation ${full}: ${v.reason}`);
  return v.value;
}

/**
 * Reads the archive written by keeper/attest.cjs. The keeper, not the web app,
 * talks to the fare upstream: that is what makes a fare observation
 * reproducible and auditable after the fact.
 */
export class AttestedSource implements PriceSource {
  readonly kind = "attested" as const;

  async getSpot(assetId: string): Promise<Observation> {
    requireAsset(assetId);
    const files = await listAttestations(assetId);
    const latest = files.at(-1);
    if (!latest) {
      throw new Error(
        `No attestation archived for ${assetId}. Run: npm run attest -- --asset ${assetId}`,
      );
    }
    return toObservation(await readAttestation(assetId, latest));
  }

  /** The attestation closest to `atTs`, which the keeper writes at expiry. */
  async getSettlement(assetId: string, atTs: number): Promise<Observation> {
    requireAsset(assetId);
    const files = await listAttestations(assetId);
    if (files.length === 0) throw new Error(`No attestations archived for ${assetId}`);
    let best: Attestation | null = null;
    for (const f of files) {
      const a = await readAttestation(assetId, f);
      if (!best || Math.abs(a.publishTime - atTs) < Math.abs(best.publishTime - atTs)) best = a;
    }
    return toObservation(best!);
  }
}

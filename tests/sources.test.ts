import { describe, expect, it } from "vitest";
import nacl from "tweetnacl";
import bs58 from "bs58";
import { checkObservation } from "@/lib/sources";
import {
  canonicalPayload,
  sha256Hex,
  validateAttestation,
  verifyAttestationSignature,
} from "@/lib/sources/attested";
import { marketName, truncateName, utf8Length } from "@/lib/names";
import type { Observation } from "@/lib/sources";
import { fareExpiryTs } from "@/config/assets";

/** An attested fare, as the keeper archives it. */
const base: Observation = {
  price: 100,
  conf: 0.1,
  publishTime: 1_800_000_000,
  sourceKind: "attested",
  evidence: "a".repeat(64),
};

describe("refuse-to-settle guards", () => {
  it("accepts a tight, timely observation", () => {
    expect(checkObservation(base, base.publishTime).ok).toBe(true);
  });

  it("rejects a confidence wider than maxConfPct", () => {
    const r = checkObservation({ ...base, conf: 1 }, base.publishTime);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/confidence too wide/);
  });

  it("accepts a confidence exactly at the bound", () => {
    expect(checkObservation({ ...base, conf: 0.5 }, base.publishTime).ok).toBe(true);
    expect(checkObservation({ ...base, conf: 0.5001 }, base.publishTime).ok).toBe(false);
  });

  /* A person attests the settlement fare, so they get an hour either side of
     the fixed 12:00 UTC expiry. Two minutes would make every lock unsettleable. */
  it("gives an attested fare an hour either side of expiry", () => {
    expect(checkObservation(base, base.publishTime + 3599).ok).toBe(true);
    expect(checkObservation(base, base.publishTime - 3599).ok).toBe(true);
    expect(checkObservation(base, base.publishTime + 3601).ok).toBe(false);
    expect(checkObservation(base, base.publishTime - 3601).ok).toBe(false);
  });

  it("holds a non-attested reading to the tight two-minute window", () => {
    const sim: Observation = { ...base, sourceKind: "simulated", evidence: undefined };
    expect(checkObservation(sim, sim.publishTime + 119).ok).toBe(true);
    expect(checkObservation(sim, sim.publishTime + 121).ok).toBe(false);
  });

  it("ignores lag when no expiry is supplied (spot read)", () => {
    expect(checkObservation(base).ok).toBe(true);
  });

  it("rejects a non-positive or non-finite price", () => {
    expect(checkObservation({ ...base, price: 0 }).ok).toBe(false);
    expect(checkObservation({ ...base, price: -1 }).ok).toBe(false);
    expect(checkObservation({ ...base, price: Number.NaN }).ok).toBe(false);
  });

  it("rejects an attested observation with no evidence hash", () => {
    const r = checkObservation({ ...base, evidence: undefined });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/no evidence hash/);
  });
});

describe("fare expiry", () => {
  const at = (iso: string) => Math.floor(new Date(iso).getTime() / 1000);

  it("lands on 12:00 UTC, tenor days later", () => {
    expect(fareExpiryTs(at("2026-12-07T09:30:00Z"), 14)).toBe(at("2026-12-21T12:00:00Z"));
  });

  it("snaps to 12:00 UTC whatever time of day the lock opened", () => {
    expect(fareExpiryTs(at("2026-12-07T00:00:01Z"), 14)).toBe(at("2026-12-21T12:00:00Z"));
    expect(fareExpiryTs(at("2026-12-07T23:59:59Z"), 14)).toBe(at("2026-12-21T12:00:00Z"));
  });

  it("is always a 12:00 UTC instant", () => {
    for (let h = 0; h < 24; h++) {
      const e = fareExpiryTs(at(`2026-12-07T${String(h).padStart(2, "0")}:15:00Z`), 7);
      expect(new Date(e * 1000).toISOString().slice(11)).toBe("12:00:00.000Z");
    }
  });
});

describe("attestation validation", () => {
  const keypair = nacl.sign.keyPair.fromSeed(new Uint8Array(32).fill(7));
  const attestor = bs58.encode(keypair.publicKey);
  const raw = JSON.stringify({ mode: "manual-operator-attestation", price: 96.4 });

  function sign(fields: {
    assetId: string;
    price: number;
    publishTime: number;
    query: Record<string, string | number>;
    evidence: string;
  }) {
    return bs58.encode(
      nacl.sign.detached(Buffer.from(canonicalPayload(fields)), keypair.secretKey),
    );
  }

  const fields = {
    assetId: "fare-lhr-jfk-eco",
    price: 96.4,
    publishTime: 1_800_000_000,
    query: { origin: "LHR", destination: "JFK", pax: 1 },
    evidence: sha256Hex(raw),
  };

  const good = {
    ...fields,
    conf: 0.19,
    currency: "USD",
    signature: sign(fields),
    attestor,
    raw,
    adapter: "fare-v1/manual",
  };

  it("accepts an attestation whose hash matches AND whose signature verifies", () => {
    const r = validateAttestation(good);
    expect(r.ok, r.ok ? "" : r.reason).toBe(true);
    expect(verifyAttestationSignature(good).ok).toBe(true);
  });

  it("rejects a malformed payload", () => {
    for (const bad of [
      { ...good, price: -1 },
      { ...good, price: "96.40" },
      { ...good, publishTime: 0 },
      { ...good, evidence: "not-a-hash" },
      { ...good, signature: "" },
      (() => {
        const { query, ...rest } = good;
        return rest;
      })(),
    ]) {
      const r = validateAttestation(bad);
      expect(r.ok, JSON.stringify(bad).slice(0, 80)).toBe(false);
    }
  });

  it("rejects a hash that does not match the archived raw payload", () => {
    const r = validateAttestation({ ...good, raw: raw + " " });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/hash mismatch/);
  });

  it("rejects a tampered price even when the schema still passes", () => {
    const r = validateAttestation({ ...good, raw: JSON.stringify({ price: 1 }) });
    expect(r.ok).toBe(false);
  });

  /**
   * The attack this stops: edit an archived file's price AND recompute its
   * evidence hash. Schema and hash both pass; only the signature catches it.
   */
  it("rejects a repriced attestation that was re-hashed to match", () => {
    const tamperedRaw = JSON.stringify({ mode: "manual-operator-attestation", price: 1 });
    const r = validateAttestation({
      ...good,
      price: 1,
      raw: tamperedRaw,
      evidence: sha256Hex(tamperedRaw),
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/signature/);
  });

  it("rejects a signature from the wrong key", () => {
    const other = nacl.sign.keyPair.fromSeed(new Uint8Array(32).fill(9));
    const r = validateAttestation({ ...good, attestor: bs58.encode(other.publicKey) });
    expect(r.ok).toBe(false);
  });

  it("rejects a signature of the wrong length or a non-base58 blob", () => {
    expect(verifyAttestationSignature({ ...good, signature: bs58.encode(new Uint8Array(32)) }).ok).toBe(false);
    expect(verifyAttestationSignature({ ...good, signature: "not base58 !!!" }).ok).toBe(false);
  });
});

describe("canonicalPayload", () => {
  const a = {
    assetId: "fare-lhr-jfk-eco",
    price: 96.4,
    publishTime: 1_800_000_000,
    query: { destination: "JFK", origin: "LHR", pax: 1 },
    evidence: "a".repeat(64),
  };

  it("is independent of query key order", () => {
    const b = { ...a, query: { pax: 1, origin: "LHR", destination: "JFK" } };
    expect(canonicalPayload(a)).toBe(canonicalPayload(b));
  });

  it("changes if any signed field changes", () => {
    const p = canonicalPayload(a);
    expect(canonicalPayload({ ...a, price: 96.41 })).not.toBe(p);
    expect(canonicalPayload({ ...a, publishTime: a.publishTime + 1 })).not.toBe(p);
    expect(canonicalPayload({ ...a, evidence: "b".repeat(64) })).not.toBe(p);
    expect(canonicalPayload({ ...a, query: { ...a.query, pax: 2 } })).not.toBe(p);
  });
});

describe("market names (1..64 BYTES on chain)", () => {
  it("leaves a short name alone", () => {
    expect(truncateName("sol 7d K=153.0000")).toBe("sol 7d K=153.0000");
  });

  it("truncates on bytes, not characters", () => {
    const label = "London → New York economy £ fare lock, fourteen day tenor, rung four";
    const out = truncateName(label);
    expect(utf8Length(label)).toBeGreaterThan(64);
    expect(utf8Length(out)).toBeLessThanOrEqual(64);
  });

  it("never leaves a broken code point behind", () => {
    const out = truncateName("a".repeat(63) + "→");
    expect(utf8Length(out)).toBeLessThanOrEqual(64);
    expect(out).not.toMatch(/�/);
  });

  it("builds a market name inside the bound", () => {
    expect(utf8Length(marketName("fare-lhr-jfk-eco", 14, 9800.123456))).toBeLessThanOrEqual(64);
  });
});

describe("both sides of a route", () => {
  it("gives every rise route a drop twin that reads the same fare readings", async () => {
    const { ASSETS, feedOf } = await import("@/config/assets");
    const rises = ASSETS.filter((a) => a.protects === "rise");
    expect(rises.length).toBeGreaterThan(0);
    for (const r of rises) {
      const d = ASSETS.find((a) => a.id === `${r.id}-drop`)!;
      expect(d.direction).toBe("down");
      expect(feedOf(d)).toBe(feedOf(r));
      expect(d.fareQuery).toEqual(r.fareQuery);
    }
  });
});

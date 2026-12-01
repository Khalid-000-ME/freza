/**
 * Shared, dependency-free attestation canonicalisation.
 *
 * CJS on purpose: both the Next.js app (TypeScript) and the keeper scripts
 * (.cjs, because @anchor-lang/core is CommonJS) must produce byte-identical
 * signing payloads. One copy, no drift.
 */
const { createHash } = require("node:crypto");

function sha256Hex(input) {
  return createHash("sha256").update(input).digest("hex");
}

function rawPayloadBytes(raw) {
  return typeof raw === "string" ? raw : JSON.stringify(raw);
}

/** Fixed key order. A differently-ordered object is a different signature. */
function canonicalPayload(a) {
  const query = Object.keys(a.query)
    .sort()
    .map((k) => `${k}=${a.query[k]}`)
    .join("&");
  return JSON.stringify({
    assetId: a.assetId,
    price: a.price,
    publishTime: a.publishTime,
    query,
    evidence: a.evidence,
  });
}

/** bs58 v5 exports the functions directly; v6 puts them on `default`. */
function b58() {
  const mod = require("bs58");
  return mod.default || mod;
}

function b58encode(bytes) {
  return b58().encode(bytes);
}

/**
 * Verify an attestation's ed25519 signature against the attestor's pubkey.
 *
 * Without this, the signature we archive is decoration: anyone editing an
 * archived file could change the price and the hash together. Checked on every
 * read, by both the app and the keeper.
 */
function verifyAttestationSignature(a) {
  const nacl = require("tweetnacl");
  try {
    const payload = Buffer.from(
      canonicalPayload({
        assetId: a.assetId,
        price: a.price,
        publishTime: a.publishTime,
        query: a.query,
        evidence: a.evidence,
      }),
    );
    const sig = b58().decode(a.signature);
    const key = b58().decode(a.attestor);
    if (sig.length !== 64) return { ok: false, reason: `signature is ${sig.length} bytes, expected 64` };
    if (key.length !== 32) return { ok: false, reason: `attestor key is ${key.length} bytes, expected 32` };
    return nacl.sign.detached.verify(payload, sig, key)
      ? { ok: true }
      : { ok: false, reason: "ed25519 signature does not verify against the attestor key" };
  } catch (e) {
    return { ok: false, reason: `signature check failed: ${e.message}` };
  }
}

module.exports = {
  sha256Hex,
  rawPayloadBytes,
  canonicalPayload,
  b58encode,
  verifyAttestationSignature,
};

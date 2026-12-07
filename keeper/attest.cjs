#!/usr/bin/env node
/**
 * keeper/attest.cjs — fare observations + evidence archive.
 *
 *   node keeper/attest.cjs --asset fare-del-dxb-eco                      # upstream (FARE_SOURCE_KIND)
 *   node keeper/attest.cjs --asset fare-del-dxb-eco --manual \
 *        --price 96.40 --screenshot ./shot.png --site skyscanner --note "cheapest"
 *
 * Each --site counts as its own source. At settlement the fare is the median
 * across sources, so reading the fare off two more sites beside Google Flights
 * means no single source decides the result.
 *
 * Writes data/attestations/<assetId>/<ts>.json containing the raw payload, its
 * sha256, the pinned query and an ed25519 signature from the keeper key.
 *
 * THIS IS TRUSTED-OPERATOR RESOLUTION. The archive exists so anyone can check
 * our work; it does not make us an oracle. Commit the archive.
 */
const fs = require("node:fs");
const path = require("node:path");
const nacl = require("tweetnacl");
const { feedOf, requireAsset, ENABLED_ASSETS } = require("../config/assets.cjs");
const {
  sha256Hex,
  rawPayloadBytes,
  canonicalPayload,
  verifyAttestationSignature,
} = require("../lib/canonical.cjs");
const { fetchFare } = require("../lib/sources/adapters/fare-v1.cjs");
const { ATTESTATION_DIR, loadKeeper, arg, log, writeJson, b58encode } = require("./common.cjs");

async function attestOne(asset, opts) {
  const keeper = loadKeeper();
  const fare = await fetchFare(asset, opts);

  const rawBytes = rawPayloadBytes(fare.raw);
  const evidence = sha256Hex(rawBytes);
  const payload = canonicalPayload({
    assetId: asset.id,
    price: fare.price,
    publishTime: fare.publishTime,
    query: fare.query,
    evidence,
  });
  const signature = b58encode(nacl.sign.detached(Buffer.from(payload), keeper.secretKey));

  const attestation = {
    assetId: asset.id,
    price: fare.price,
    /** A fare is not one number. We publish a non-zero confidence to say so. */
    conf: fare.price * 0.002,
    publishTime: fare.publishTime,
    currency: fare.currency,
    query: fare.query,
    evidence,
    signature,
    attestor: keeper.publicKey.toBase58(),
    raw: fare.raw,
    adapter: fare.adapter,
  };

  // Verify what we just signed before we archive it: a signature that does not
  // verify is worse than no signature, because it looks like proof.
  const check = verifyAttestationSignature(attestation);
  if (!check.ok) throw new Error(`refusing to archive: ${check.reason}`);

  /* One reading per route, shared by its rise and drop sides. */
  const file = path.join(ATTESTATION_DIR, feedOf(asset), `${fare.publishTime}.json`);
  writeJson(file, attestation);
  log(`attested ${asset.id} = ${fare.price} ${fare.currency}`);
  log(`  evidence sha256 ${evidence}`);
  log(`  archived ${path.relative(process.cwd(), file)}`);
  return attestation;
}

async function main() {
  const assetId = arg("asset");
  const manual = arg("manual", false) !== false;
  const opts = {
    kind: manual ? "manual" : arg("snapshot") ? "snapshot" : undefined,
    snapshot: typeof arg("snapshot") === "string" ? arg("snapshot") : undefined,
    price: arg("price") ? Number(arg("price")) : undefined,
    note: typeof arg("note") === "string" ? arg("note") : undefined,
    site: typeof arg("site") === "string" ? arg("site") : undefined,
    observedAt: typeof arg("at") === "string" ? arg("at") : undefined,
  };

  const shot = arg("screenshot");
  if (typeof shot === "string") {
    opts.screenshotSha256 = sha256Hex(fs.readFileSync(shot));
    log(`screenshot ${shot} -> sha256 ${opts.screenshotSha256}`);
  }

  const assets = assetId
    ? [requireAsset(String(assetId))]
    : ENABLED_ASSETS.filter((a) => a.class === "fare" && a.protects === "rise");

  if (assets.length === 0) throw new Error("No fare assets to attest.");
  for (const a of assets) {
    if (a.class !== "fare") throw new Error(`${a.id} is not a fare asset`);
    await attestOne(a, opts);
  }
}

module.exports = { attestOne };

if (require.main === module) {
  main().catch((e) => {
    console.error(`attest failed: ${e.message}`);
    process.exit(1);
  });
}

#!/usr/bin/env node
/**
 * keeper/resolve.cjs — settle expired products, direction-aware.
 *
 * Run every 15 minutes from cron (see README for the crontab line).
 *
 * A fare lock expires at 12:00 UTC. It settles from the attested fare closest
 * to that moment, and only if one was signed within an hour of it — otherwise
 * it is skipped and retried, never settled on a stale print.
 *
 * A single misplaced comparison here silently inverts every payout in the
 * system, so the side comes from lib/pricing-core.cjs `settlementSide` — the
 * same function the unit tests hammer in isolation.
 *
 * Refuses to resolve on a bad observation (wide confidence, stale print, hash
 * mismatch): logs the reason, skips, retries next pass.
 */
const path = require("node:path");
const fs = require("node:fs");
const { PublicKey } = require("@solana/web3.js");
const { feedOf, requireAsset } = require("../config/assets.cjs");
const pricing = require("../lib/pricing-core.cjs");
const {
  makeClient,
  loadProducts,
  saveProducts,
  appendResolutionLog,
  checkObservation,
  ATTESTATION_DIR,
  readJson,
  arg,
  log,
} = require("./common.cjs");

/** Every signed fare reading for a route's feed that passes its hash and signature checks. */
function verifiedReadings(assetId) {
  const dir = path.join(ATTESTATION_DIR, feedOf(requireAsset(assetId)));
  if (!fs.existsSync(dir)) return [];
  const { sha256Hex, rawPayloadBytes, verifyAttestationSignature } = require("../lib/canonical.cjs");
  const out = [];
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".json"))) {
    const a = readJson(path.join(dir, f), null);
    if (!a) continue;
    if (sha256Hex(rawPayloadBytes(a.raw)) !== a.evidence) {
      log(`  ! ${assetId}/${f}: evidence hash mismatch, ignoring this attestation`);
      continue;
    }
    const sig = verifyAttestationSignature(a);
    if (!sig.ok) {
      log(`  ! ${assetId}/${f}: ${sig.reason}, ignoring this attestation`);
      continue;
    }
    out.push(toObservation(a));
  }
  return out;
}

function toObservation(best) {
  return {
    price: best.price,
    conf: best.conf,
    publishTime: best.publishTime,
    sourceKind: "attested",
    query: best.query,
    evidence: best.evidence,
    signature: best.signature,
    label: `attested · ${best.adapter}`,
    /* Kept so the settlement can tell sources apart from signed evidence. */
    raw: best.raw,
  };
}

function attestationNearest(assetId, atTs) {
  let best = null;
  for (const a of verifiedReadings(assetId) || []) {
    if (!best || Math.abs(a.publishTime - atTs) < Math.abs(best.publishTime - atTs)) best = a;
  }
  return best;
}

async function getSettlement(asset, atTs) {
  /* The median across sources inside the window, else the nearest reading so
     the stale-reading guard below can explain why it was refused. */
  const { settlementReading } = require("../lib/settlement.cjs");
  const obs = settlementReading({ expiryTs: atTs }, verifiedReadings(asset.id)) || attestationNearest(asset.id, atTs);
  if (!obs) {
    throw new Error(
      `No attested fare near ${new Date(atTs * 1000).toISOString()} for ${asset.id}. ` +
        `Attest the settlement fare within an hour of 12:00 UTC on the expiry day.`,
    );
  }
  return obs;
}

async function resolveProduct(client, product) {
  const asset = requireAsset(product.assetId);
  log(`resolving ${product.id} (expiry ${new Date(product.expiryTs * 1000).toISOString()})`);

  let obs;
  try {
    obs = await getSettlement(asset, product.expiryTs);
  } catch (e) {
    log(`  SKIP ${product.id}: ${e.message}`);
    return false;
  }

  const guard = checkObservation(obs, product.expiryTs);
  if (!guard.ok) {
    log(`  SKIP ${product.id}: ${guard.reason} — will retry next pass`);
    return false;
  }

  log(`  settlement ${obs.price} ${product.priceCurrency} @ ${obs.publishTime} (${obs.sourceKind})`);
  if (obs.sources) {
    log(`  from ${obs.sources.length} source(s): ${obs.sources.map((x) => `${x.source} ${x.price}`).join(", ")}`);
    if (obs.spread > 0.1) log(`  ! sources disagree by ${(obs.spread * 100).toFixed(1)}%; settling on the median`);
  }
  const { raw: _raw, ...kept } = obs;
  product.settlement = kept;
  product.resolutionLog = product.resolutionLog || [];

  for (const rung of product.rungs) {
    const side = pricing.settlementSide(obs.price, rung.strike, product.direction);
    const already = product.resolutionLog.find((r) => r.rung === rung.index);
    if (already) continue;

    let tx;
    try {
      tx = await client.send.resolveMarket(new PublicKey(rung.market), side);
    } catch (e) {
      log(`  ! rung ${rung.index} resolveMarket failed: ${e.message}`);
      return false;
    }
    log(`  rung ${rung.index} K=${rung.strike.toFixed(4)} -> ${side.toUpperCase()}  ${tx}`);
    const entry = { rung: rung.index, obs: kept, side, tx };
    product.resolutionLog.push(entry);
    appendResolutionLog({
      productId: product.id,
      assetId: product.assetId,
      direction: product.direction,
      strike: rung.strike,
      ...entry,
      resolvedAt: Math.floor(Date.now() / 1000),
    });
  }

  const paid = product.resolutionLog.filter((r) => r.side === "yes").length;
  product.status = "resolved";
  log(`  resolved: ${paid}/${product.rungs.length} rungs pay out`);
  return true;
}

async function main() {
  const now = Math.floor(Date.now() / 1000);
  const only = arg("product");
  const { client, keypair } = makeClient();
  log(`keeper ${keypair.publicKey.toBase58()}`);

  const products = loadProducts();
  const due = products.filter(
    (p) => !["resolved", "refunding", "refunded"].includes(p.status) && p.expiryTs <= now && (!only || p.id === only),
  );

  if (due.length === 0) {
    log("nothing due");
    return;
  }

  let changed = false;
  for (const p of due) {
    if (await resolveProduct(client, p)) changed = true;
    else p.status = "expired";
  }
  if (changed || due.length) saveProducts(products);
  log("done. data/resolution-log.json is the public audit trail.");
}

module.exports = { verifiedReadings, resolveProduct };

if (require.main === module) {
  main().catch((e) => {
    console.error(`resolve failed: ${e.message}`);
    process.exit(1);
  });
}

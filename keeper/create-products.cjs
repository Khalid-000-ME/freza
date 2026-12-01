#!/usr/bin/env node
/**
 * keeper/create-products.cjs — build one shared ladder per (asset, tenor).
 *
 *   node keeper/create-products.cjs                        # every enabled asset
 *   node keeper/create-products.cjs --asset sol --tenor 7
 *   node keeper/create-products.cjs --asset sol --secs 600  # short demo product
 *   node keeper/create-products.cjs --dry-run
 *
 * Ladders are SHARED, never per-user: one (asset, tenor, creation spot) product
 * serves everyone who wants that lock. A 5-rung ladder costs ~0.25 SOL, so
 * per-user ladders would be unaffordable.
 */
const path = require("node:path");
const { requireAsset, ENABLED_ASSETS } = require("../config/assets.cjs");
const pricing = require("../lib/pricing-core.cjs");
const { CONFIG } = require("../config/runtime.cjs");
const {
  makeClient,
  loadProducts,
  saveProducts,
  pythSpot,
  checkObservation,
  ATTESTATION_DIR,
  readJson,
  arg,
  log,
} = require("./common.cjs");
const fs = require("node:fs");

/** Seed scales with the rung's fair value so capital isn't stranded on tails. */
function seedForRung(fairDigital) {
  const seed = 20 * Math.max(fairDigital, 0.05);
  return Math.round(seed * 100) / 100;
}

function truncateNameBytes(name, maxBytes = 64) {
  const buf = Buffer.from(name, "utf8");
  if (buf.length <= maxBytes) return name;
  return buf.slice(0, maxBytes).toString("utf8").replace(/�+$/, "");
}

/** Latest archived attestation for a fare asset, schema+hash checked. */
function latestAttestation(assetId) {
  const dir = path.join(ATTESTATION_DIR, assetId);
  if (!fs.existsSync(dir)) return null;
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
  const last = files[files.length - 1];
  if (!last) return null;
  const a = readJson(path.join(dir, last), null);
  if (!a) return null;
  const { sha256Hex, rawPayloadBytes, verifyAttestationSignature } = require("../lib/canonical.cjs");
  const actual = sha256Hex(rawPayloadBytes(a.raw));
  if (actual !== a.evidence) {
    throw new Error(`Attestation ${last} for ${assetId}: hash mismatch (${actual} != ${a.evidence})`);
  }
  const sig = verifyAttestationSignature(a);
  if (!sig.ok) throw new Error(`Attestation ${last} for ${assetId}: ${sig.reason}`);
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

async function getSpot(asset) {
  if (asset.source.kind === "pyth") return pythSpot(asset.source.feedId);
  const obs = latestAttestation(asset.id);
  if (!obs) {
    throw new Error(
      `No attestation archived for ${asset.id}. Run:\n` +
        `  node keeper/attest.cjs --asset ${asset.id} --manual --price <fare> --screenshot <file>`,
    );
  }
  return obs;
}

async function createLadder(ctx, asset, tenorSecs, tenorDays) {
  const { client, dryRun } = ctx;
  const obs = await getSpot(asset);
  const guard = checkObservation(obs);
  if (!guard.ok) throw new Error(`Refusing to create ${asset.id}: ${guard.reason}`);

  const S = obs.price;
  const T = tenorDays / 365;
  const step = asset.cap / asset.rungCount;
  const createdTs = Math.floor(Date.now() / 1000);

  log(
    `${asset.id} ${tenorDays}d (${tenorSecs}s): spot ${S} ${asset.priceCurrency}, ` +
      `direction ${asset.direction}, ${asset.rungCount} rungs, cap ${(asset.cap * 100).toFixed(1)}%`,
  );

  const rungs = [];
  let totalSeed = 0;
  for (let i = 0; i < asset.rungCount; i++) {
    const K = pricing.strikeFor(S, step, i, asset.direction);
    const fair = pricing.digital(S, K, asset.sigma, T, asset.direction);
    const seedBps = pricing.seedPriceBps(fair, CONFIG.loadBps);
    const depositUsdc = seedForRung(fair);
    totalSeed += depositUsdc;
    const name = truncateNameBytes(`${asset.id} ${tenorDays}d K=${K.toFixed(4)}`);

    log(
      `  rung ${i}: K=${K.toFixed(4)} fair=${fair.toFixed(6)} seed=${seedBps}bps ` +
        `deposit=${depositUsdc} USDC${seedBps === 100 || seedBps === 9900 ? "  (clamped)" : ""}`,
    );

    if (dryRun) {
      rungs.push({
        index: i,
        strike: K,
        market: "DRYRUN".padEnd(44, "1"),
        marketId: -1,
        yesMint: "DRYRUN".padEnd(44, "1"),
        noMint: "DRYRUN".padEnd(44, "1"),
        seededPriceBps: seedBps,
        fairDigitalAtCreation: fair,
      });
      continue;
    }

    const created = await client.send.createMarket({
      name,
      durationSecs: tenorSecs,
      initialPriceBps: seedBps,
      depositUsdc,
    });
    const marketPda = new (require("@solana/web3.js").PublicKey)(created.marketPda);
    rungs.push({
      index: i,
      strike: K,
      market: created.marketPda,
      marketId: created.marketId,
      yesMint: client.yesMint(marketPda).toBase58(),
      noMint: client.noMint(marketPda).toBase58(),
      seededPriceBps: seedBps,
      fairDigitalAtCreation: fair,
      createTx: created.signature,
    });
    log(`    market ${created.marketPda} (id ${created.marketId})`);
  }

  const tenorLabel = tenorSecs < 86400 ? `${Math.round(tenorSecs / 60)}m` : `${tenorDays}d`;
  const product = {
    id: `${asset.id}-${tenorLabel}-${new Date(createdTs * 1000).toISOString().slice(0, 10)}`,
    assetId: asset.id,
    class: asset.class,
    direction: asset.direction,
    label: asset.label,
    sourceKind: obs.sourceKind,
    priceCurrency: asset.priceCurrency,
    deliveredCurrency: asset.deliveredCurrency,
    tenorDays,
    createdTs,
    expiryTs: createdTs + tenorSecs,
    spotAtCreation: S,
    spotObservation: obs,
    sigma: asset.sigma,
    cap: asset.cap,
    rungCount: asset.rungCount,
    rungs,
    status: "open",
    note: asset.note,
  };

  log(`  -> product ${product.id}, seeded ${totalSeed.toFixed(2)} USDC across ${rungs.length} rungs`);
  return product;
}

async function main() {
  const dryRun = arg("dry-run", false) !== false;
  const only = arg("asset");
  const tenorArg = arg("tenor");
  const secsArg = arg("secs");

  const ctx = dryRun ? { client: null, dryRun: true } : { ...makeClient(), dryRun: false };
  if (dryRun) log("DRY RUN — pricing only, no markets created");
  else log(`keeper ${ctx.keypair.publicKey.toBase58()} on ${CONFIG.rpcUrl}`);

  const assets = only ? [requireAsset(String(only))] : ENABLED_ASSETS;
  const products = loadProducts();

  for (const asset of assets) {
    if (secsArg) {
      const secs = Number(secsArg);
      if (secs < 300) throw new Error("durationSecs must be >= 300 (on-chain minimum)");
      products.push(await createLadder(ctx, asset, secs, secs / 86400));
      continue;
    }
    const tenors = tenorArg ? [Number(tenorArg)] : asset.tenorsDays;
    for (const days of tenors) {
      products.push(await createLadder(ctx, asset, Math.round(days * 86400), days));
    }
  }

  if (!dryRun) {
    saveProducts(products);
    log(`wrote ${products.length} products to data/products.json`);
  }
}

main().catch((e) => {
  console.error(`create-products failed: ${e.message}`);
  process.exit(1);
});

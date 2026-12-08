#!/usr/bin/env node
/**
 * keeper/create-products.cjs — build one shared fare-lock ladder per route.
 *
 *   node keeper/create-products.cjs --asset fare-lhr-jfk-eco
 *   node keeper/create-products.cjs --asset fare-lhr-jfk-eco --dry-run
 *   node keeper/create-products.cjs --all        # every route (≈0.2 SOL each)
 *
 * Before this runs, the route needs a current attested fare:
 *
 *   node keeper/attest.cjs --asset fare-lhr-jfk-eco --manual \
 *        --price <fare in USD> --screenshot <file>
 *
 * Ladders are SHARED, never per-user: one ladder serves everyone who wants to
 * hold that route's fare. A five-rung ladder costs about 0.2 SOL to create, so
 * the script asks for one route at a time unless told --all.
 *
 * Every fare lock expires at 12:00 UTC on its last day, so the operator knows
 * exactly when to attest the settlement fare (see keeper/resolve.cjs).
 */
const fs = require("node:fs");
const path = require("node:path");
const { PublicKey } = require("@solana/web3.js");
const { feedOf, requireAsset, ENABLED_ASSETS, fareExpiryTs, FARE_EXPIRY_UTC_HOUR } = require("../config/assets.cjs");
const pricing = require("../lib/pricing-core.cjs");
const { CONFIG } = require("../config/runtime.cjs");
const {
  makeClient,
  loadProducts,
  saveProducts,
  checkObservation,
  ATTESTATION_DIR,
  readJson,
  arg,
  log,
} = require("./common.cjs");

/**
 * How much collateral to seed into a rung.
 *
 * A rung must be able to SELL `coverPerRung` YES tokens without price impact
 * eating the cover. Measured on devnet: a 20 mUSDC pool filled only a third of
 * a 10-token order. Depth in USDC scales with tokens x price, so:
 *
 *   seed ~= 3 x coverPerRung x digital
 *
 * capped so one ladder never needs more collateral than the keeper holds.
 */
function seedForRung(fairDigital, coverPerRung) {
  const seed = 3 * coverPerRung * Math.max(fairDigital, 0.02);
  return Math.round(Math.min(Math.max(seed, 10), 120) * 100) / 100;
}

function truncateNameBytes(name, maxBytes = 64) {
  const buf = Buffer.from(name, "utf8");
  if (buf.length <= maxBytes) return name;
  return buf.slice(0, maxBytes).toString("utf8").replace(/�+$/, "");
}

/** Latest archived attestation for a route, hash- and signature-checked. */
function latestAttestation(assetId) {
  const dir = path.join(ATTESTATION_DIR, feedOf(requireAsset(assetId)));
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

async function createLadder(ctx, asset, tenorDays) {
  const { client, dryRun } = ctx;

  const obs = latestAttestation(asset.id);
  if (!obs) {
    throw new Error(
      `No fare attested for ${asset.id}. Run:\n` +
        `  node keeper/attest.cjs --asset ${asset.id} --manual --price <fare> --screenshot <file>`,
    );
  }
  const guard = checkObservation(obs);
  if (!guard.ok) throw new Error(`Refusing to create ${asset.id}: ${guard.reason}`);

  /* A fare that was attested long ago is not today's fare. */
  const ageHours = (Date.now() / 1000 - obs.publishTime) / 3600;
  if (ageHours > 24) {
    throw new Error(
      `The latest attested fare for ${asset.id} is ${ageHours.toFixed(1)}h old. ` +
        `Attest today's fare before creating a lock on it.`,
    );
  }

  const S = obs.price;
  const createdTs = Math.floor(Date.now() / 1000);
  const expiryTs = fareExpiryTs(createdTs, tenorDays);
  /* Price to the actual expiry, not the nominal tenor: 12:00 UTC snapping can
     move it by up to a day. */
  const days = (expiryTs - createdTs) / 86400;
  const T = days / 365;
  const step = asset.cap / asset.rungCount;

  /* Volatility: the route's own measured 14-day swings when a saved search has
     a price history, never below the configured floor. */
  const q = asset.fareQuery;
  const snapFile = path.join(__dirname, "..", "data", "fare-snapshots", `${q.origin}-${q.destination}-${q.departureDate}-${q.cabin}.json`);
  const history = fs.existsSync(snapFile)
    ? ((JSON.parse(fs.readFileSync(snapFile, "utf8")).insights || {}).history || []).map((h) => h.price)
    : [];
  const measured = pricing.horizonSigma(history, 14);
  const sigma = Math.max(asset.sigma, measured || 0);
  /* Expected rise for any part of the hold inside the last three weeks. */
  const departs = Date.parse(`${q.departureDate}T00:00:00Z`) / 1000;
  const drift = pricing.bookingCurveDrift((departs - createdTs) / 86400, (departs - expiryTs) / 86400);
  log(
    `  volatility ${(sigma * 100).toFixed(0)}% (${measured ? `measured ${(measured * 100).toFixed(0)}%` : "no history, floor"}), ` +
      `expected rise over the hold ${(Math.expm1(drift) * 100).toFixed(1)}%`,
  );

  log(
    `${asset.id}: fare ${S} ${asset.priceCurrency}, expires ` +
      `${new Date(expiryTs * 1000).toISOString()} (${days.toFixed(2)}d), ` +
      `${asset.rungCount} rungs, cap ${(asset.cap * 100).toFixed(1)}%`,
  );

  const plaus = pricing.capPlausibility(asset.cap, sigma, days);
  if (plaus.verdict !== "sane") {
    log(
      `  ! cap ${(asset.cap * 100).toFixed(2)}% is ${plaus.sigmas.toFixed(1)} sigma out over ` +
        `${days.toFixed(1)}d: ` +
        (plaus.verdict === "unreachable"
          ? `this lock would almost never pay. Suggested cap ` +
            `${(pricing.suggestCap(sigma, days) * 100).toFixed(2)}%.`
          : `this lock would pay in full almost every time.`),
    );
  }

  /* Deep enough to sell the largest lock the route allows. */
  const coverPerRung = S * asset.maxSeats * step;

  const rungs = [];
  let totalSeed = 0;
  for (let i = 0; i < asset.rungCount; i++) {
    const K = pricing.strikeFor(S, step, i, asset.direction);
    const fair = pricing.digital(S, K, sigma, T, asset.direction, drift);
    const seedBps = pricing.seedPriceBps(fair, CONFIG.loadBps);
    const depositUsdc = seedForRung(fair, coverPerRung);
    totalSeed += depositUsdc;

    log(
      `  rung ${i}: fare ${asset.direction === "up" ? "above" : "below"} ${K.toFixed(2)} pays · fair ${(fair * 100).toFixed(2)}% · ` +
        `seed ${seedBps}bps · deposit ${depositUsdc} mUSDC` +
        (seedBps === 100 || seedBps === 9900 ? "  (clamped)" : ""),
    );

    if (dryRun) {
      rungs.push({
        index: i,
        strike: K,
        market: "DRYRUN".padEnd(44, "1"),
        marketId: 0,
        yesMint: "DRYRUN".padEnd(44, "1"),
        noMint: "DRYRUN".padEnd(44, "1"),
        seededPriceBps: seedBps,
        fairDigitalAtCreation: fair,
      });
      continue;
    }

    /* Every rung ends at the same 12:00 UTC, whenever its transaction lands. */
    const durationSecs = expiryTs - Math.floor(Date.now() / 1000);
    if (durationSecs < CONFIG.recommendedMinDurationSecs) {
      throw new Error(`expiry ${expiryTs} is too close to create a market`);
    }

    const created = await client.send.createMarket({
      name: truncateNameBytes(`${asset.id} ${tenorDays}d K=${K.toFixed(2)}`),
      durationSecs,
      initialPriceBps: seedBps,
      depositUsdc,
    });
    const pda = new PublicKey(created.marketPda);
    rungs.push({
      index: i,
      strike: K,
      market: created.marketPda,
      marketId: created.marketId,
      yesMint: client.yesMint(pda).toBase58(),
      noMint: client.noMint(pda).toBase58(),
      seededPriceBps: seedBps,
      fairDigitalAtCreation: fair,
      createTx: created.signature,
    });
    log(`    market ${created.marketPda}`);
  }

  const product = {
    id: `${asset.id}-${tenorDays}d-${new Date(expiryTs * 1000).toISOString().slice(0, 10)}`,
    assetId: asset.id,
    class: asset.class,
    direction: asset.direction,
    label: asset.label,
    sourceKind: obs.sourceKind,
    priceCurrency: asset.priceCurrency,
    tenorDays: days,
    createdTs,
    expiryTs,
    spotAtCreation: S,
    spotObservation: obs,
    sigma,
    cap: asset.cap,
    rungCount: asset.rungCount,
    rungs,
    status: "open",
  };

  log(
    `  -> ${product.id}: seeded ${totalSeed.toFixed(2)} mUSDC, ` +
      `deep enough for ${asset.maxSeats} seat(s)`,
  );
  log(
    `  Attest the settlement fare between ${FARE_EXPIRY_UTC_HOUR - 1}:00 and ` +
      `${FARE_EXPIRY_UTC_HOUR + 1}:00 UTC on ${new Date(expiryTs * 1000).toISOString().slice(0, 10)}.`,
  );
  return product;
}

async function main() {
  const dryRun = arg("dry-run", false) !== false;
  const all = arg("all", false) !== false;
  const only = arg("asset");

  if (!only && !all) {
    throw new Error(
      "Name a route with --asset <id>, or pass --all. Each ladder costs about 0.2 SOL.\n" +
        `Routes: ${ENABLED_ASSETS.map((a) => a.id).join(", ")}`,
    );
  }

  const ctx = dryRun ? { client: null, dryRun: true } : { ...makeClient(), dryRun: false };
  if (dryRun) log("DRY RUN — pricing only, no markets created");
  else log(`keeper ${ctx.keypair.publicKey.toBase58()} on ${CONFIG.rpcUrl}`);

  const assets = only ? [requireAsset(String(only))] : ENABLED_ASSETS;
  const products = loadProducts();

  for (const asset of assets) {
    for (const tenorDays of asset.tenorsDays) {
      const product = await createLadder(ctx, asset, tenorDays);
      /* Same route and expiry as an earlier hold: keep ids unique. */
      let id = product.id;
      for (let n = 2; products.some((p) => p.id === id); n++) id = `${product.id}-v${n}`;
      product.id = id;
      products.push(product);
    }
  }

  if (!dryRun) {
    saveProducts(products);
    log(`wrote ${products.length} product(s) to data/products.json`);
  }
}

main().catch((e) => {
  console.error(`create-products failed: ${e.message}`);
  process.exit(1);
});

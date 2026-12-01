/**
 * Keeper plumbing shared by every script. CJS throughout: @anchor-lang/core is
 * CommonJS and raw-Node ESM breaks on its named `BN` export.
 */
const fs = require("node:fs");
const path = require("node:path");
const { AnchorProvider, Wallet } = require("@anchor-lang/core");
const { Connection, Keypair, PublicKey } = require("@solana/web3.js");
const { PmAmmClient } = require("@pm-amm/sdk");
const { CONFIG, assertDevnet } = require("../config/runtime.cjs");

const ROOT = path.join(__dirname, "..");
const DATA = path.join(ROOT, "data");
const PRODUCTS_PATH = path.join(DATA, "products.json");
const RESOLUTION_LOG_PATH = path.join(DATA, "resolution-log.json");
const STATS_PATH = path.join(DATA, "stats.json");
const ATTESTATION_DIR = path.join(DATA, "attestations");

function loadKeeper() {
  const p = path.resolve(ROOT, CONFIG.keeperKeypair);
  if (!fs.existsSync(p)) {
    throw new Error(
      `Keeper keypair not found at ${p}. Create one with:\n` +
        `  solana-keygen new --no-bip39-passphrase -o ${p}\n` +
        `then fund it: solana airdrop 2 <pubkey> --url devnet`,
    );
  }
  const secret = Uint8Array.from(JSON.parse(fs.readFileSync(p, "utf8")));
  return Keypair.fromSecretKey(secret);
}

function makeClient() {
  assertDevnet();
  const connection = new Connection(CONFIG.rpcUrl, "confirmed");
  const keypair = loadKeeper();
  const provider = new AnchorProvider(connection, new Wallet(keypair), { commitment: "confirmed" });
  const client = PmAmmClient.fromProvider(
    provider,
    new PublicKey(CONFIG.pmAmmProgramId),
    new PublicKey(CONFIG.usdcMint),
  );
  return { connection, keypair, provider, client };
}

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return fallback;
  }
}

function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value, null, 2) + "\n");
}

function loadProducts() {
  return readJson(PRODUCTS_PATH, { updatedTs: 0, products: [] }).products;
}

function saveProducts(products) {
  writeJson(PRODUCTS_PATH, { updatedTs: Math.floor(Date.now() / 1000), products });
}

function appendResolutionLog(entry) {
  const log = readJson(RESOLUTION_LOG_PATH, { entries: [] });
  log.entries.push(entry);
  log.updatedTs = Math.floor(Date.now() / 1000);
  writeJson(RESOLUTION_LOG_PATH, log);
}

/** Pyth Hermes read. Price endpoints require an API key since 2026 (docs/VERIFIED.md). */
async function pythSpot(feedId, atTs) {
  const base = CONFIG.pyth.hermesUrl.replace(/\/$/, "");
  const url = new URL(
    atTs ? `${base}/v2/updates/price/${Math.floor(atTs)}` : `${base}/v2/updates/price/latest`,
  );
  url.searchParams.append("ids[]", feedId);
  url.searchParams.append("parsed", "true");
  url.searchParams.append("encoding", "hex");

  const headers = { accept: "application/json" };
  if (CONFIG.pyth.apiKey) headers.authorization = `Bearer ${CONFIG.pyth.apiKey}`;

  const res = await fetch(url, { headers });
  if (res.status === 401) {
    throw new Error(
      "Pyth Hermes returned 401 unauthorized. Set PYTH_HERMES_API_KEY " +
        "(see docs/VERIFIED.md). The keeper will not substitute a made-up price.",
    );
  }
  if (!res.ok) throw new Error(`Hermes ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const json = await res.json();
  const p = (json.parsed || [])[0];
  if (!p) throw new Error(`Hermes returned no parsed price for ${feedId}`);
  const f = Math.pow(10, p.price.expo);
  return {
    price: Number(p.price.price) * f,
    conf: Number(p.price.conf) * f,
    publishTime: p.price.publish_time,
    sourceKind: "pyth",
    label: "pyth",
  };
}

/** Spot for any asset, whichever source its config names. */
async function spotFor(asset, atTs) {
  if (asset.source.kind === "pyth") return pythSpot(asset.source.feedId, atTs);
  if (asset.source.kind === "coingecko") {
    const { coingeckoSpot, coingeckoSettlement } = require("../lib/sources/coingecko.cjs");
    return atTs ? coingeckoSettlement(asset.source, atTs) : coingeckoSpot(asset.source);
  }
  throw new Error(`spotFor: ${asset.id} has no live source (kind ${asset.source.kind})`);
}

/** The §7.4 guards, in the keeper. Skip and retry rather than resolve on garbage. */
function checkObservation(obs, expectedTs) {
  if (!Number.isFinite(obs.price) || obs.price <= 0) {
    return { ok: false, reason: `non-positive or non-finite price (${obs.price})` };
  }
  if (!Number.isFinite(obs.conf) || obs.conf < 0) {
    return { ok: false, reason: `invalid confidence (${obs.conf})` };
  }
  /* A public API publishes no confidence interval, so that guard cannot run
     for it; staleness still applies. */
  if (!(obs.sourceKind === "api" && obs.conf === 0)) {
    const confPct = obs.conf / obs.price;
    if (confPct > CONFIG.maxConfPct) {
      return { ok: false, reason: `confidence too wide: ${(confPct * 100).toFixed(4)}%` };
    }
  }
  if (expectedTs !== undefined) {
    const lag = Math.abs(obs.publishTime - expectedTs);
    if (lag > CONFIG.maxLagSecs) {
      return { ok: false, reason: `stale: |publishTime - expiry| = ${lag}s > ${CONFIG.maxLagSecs}s` };
    }
  }
  if (obs.sourceKind === "attested" && !obs.evidence) {
    return { ok: false, reason: "attested observation carries no evidence hash" };
  }
  return { ok: true };
}

/** bs58 v5 exports the functions directly; v6 puts them on `default`. */
function b58encode(bytes) {
  const bs58 = require("bs58");
  const impl = bs58.default || bs58;
  return impl.encode(bytes);
}

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  if (i === -1) return fallback;
  const v = process.argv[i + 1];
  return v && !v.startsWith("--") ? v : true;
}

function log(...a) {
  console.log(`[${new Date().toISOString()}]`, ...a);
}

module.exports = {
  ROOT,
  DATA,
  PRODUCTS_PATH,
  RESOLUTION_LOG_PATH,
  STATS_PATH,
  ATTESTATION_DIR,
  CONFIG,
  loadKeeper,
  makeClient,
  readJson,
  writeJson,
  loadProducts,
  saveProducts,
  appendResolutionLog,
  pythSpot,
  spotFor,
  checkObservation,
  arg,
  log,
  b58encode,
};

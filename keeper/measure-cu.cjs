#!/usr/bin/env node
/**
 * keeper/measure-cu.cjs — measure what a multi-rung buy really costs.
 *
 *   node keeper/measure-cu.cjs                 # create probe markets, measure
 *   node keeper/measure-cu.cjs --reuse         # reuse the markets from last run
 *   node keeper/measure-cu.cjs --send          # also land the packed buy on chain
 *
 * Two limits decide how wide a ladder can be, and both have to be measured
 * rather than assumed:
 *
 *   SIZE    1232 bytes per transaction. Each swap carries a long account list.
 *   COMPUTE 1.4M units. Each swap solves the pm-AMM invariant on chain, and the
 *           cost depends on WHERE on the curve the market is priced — a market
 *           seeded at 1% costs far more to solve than one at 43%.
 *
 * So the probe seeds markets across the range a real fare ladder uses and
 * measures each rung on its own with the full budget, then reports how the
 * planner packs them.
 *
 * It is a PROBE, not a product: markets are named "cu-probe", strikes are
 * arbitrary, no price feed is involved, and nothing is written to
 * data/products.json or data/resolution-log.json.
 */
const fs = require("node:fs");
const path = require("node:path");
const { ComputeBudgetProgram, PublicKey } = require("@solana/web3.js");
const { i80f48ToNumber, priceFromReserves, estimateSwapOutput } = require("@pm-amm/sdk/math");
const pricing = require("../lib/pricing-core.cjs");
const { CONFIG } = require("../config/runtime.cjs");
const {
  buildBuyGroups,
  simulateGroup,
  CU_MAX,
  MAX_TX_BYTES,
} = require("../lib/buy.cjs");
const { makeClient, arg, log } = require("./common.cjs");

const DURATION_SECS = CONFIG.recommendedMinDurationSecs;
const NOTIONAL = 200;
const STEP = 0.05;
const CACHE = path.join(__dirname, "..", "data", ".cu-probe-markets.json");

/** The seed prices a real 14-day fare ladder produces (see create-products). */
const SEED_BPS = [4333, 1725, 498, 106, 100];

async function makeMarkets(client) {
  const rungs = [];
  for (let i = 0; i < SEED_BPS.length; i++) {
    const created = await client.send.createMarket({
      name: `cu-probe r${i} ${SEED_BPS[i]}bps`,
      durationSecs: DURATION_SECS,
      initialPriceBps: SEED_BPS[i],
      depositUsdc: 20,
    });
    const pda = new PublicKey(created.marketPda);
    rungs.push({
      index: i,
      seedBps: SEED_BPS[i],
      market: created.marketPda,
      yesMint: client.yesMint(pda).toBase58(),
    });
    log(`  rung ${i}: seeded ${SEED_BPS[i]}bps  ${created.marketPda}`);
  }
  fs.writeFileSync(CACHE, JSON.stringify({ createdTs: Date.now(), rungs }, null, 2));
  return rungs;
}

async function main() {
  const reuse = arg("reuse", false) !== false;
  const send = arg("send", false) !== false;
  const { client, connection, keypair } = makeClient();
  const owner = keypair.publicKey;

  log(`keeper ${owner.toBase58()}`);

  let rungs;
  if (reuse && fs.existsSync(CACHE)) {
    rungs = JSON.parse(fs.readFileSync(CACHE, "utf8")).rungs;
    log(`reusing ${rungs.length} probe markets from ${path.basename(CACHE)}`);
  } else {
    log(`creating ${SEED_BPS.length} probe markets at ${DURATION_SECS}s`);
    rungs = await makeMarkets(client);
  }

  /* Size each leg off the live curve, exactly as /api/quote does. */
  const rungNotional = NOTIONAL * STEP;
  const buyRungs = [];
  for (const r of rungs) {
    const m = await client.fetchMarket(new PublicKey(r.market));
    if (!m) throw new Error(`probe market ${r.market} is gone — rerun without --reuse`);
    if (m.endTs.toNumber() <= Math.floor(Date.now() / 1000)) {
      throw new Error("probe markets have expired — rerun without --reuse");
    }
    const now = Math.floor(Date.now() / 1000);
    const lEff = i80f48ToNumber(m.lZero) * Math.sqrt(Math.max(m.endTs.toNumber() - now, 1));
    const price = priceFromReserves(i80f48ToNumber(m.reserveYes), i80f48ToNumber(m.reserveNo), lEff);
    const usdcIn = (rungNotional * price) / (1 - 0.02);
    const amountInRaw = Math.max(pricing.toRaw(usdcIn), 1000);
    const { output } = estimateSwapOutput(
      i80f48ToNumber(m.reserveYes),
      i80f48ToNumber(m.reserveNo),
      lEff,
      amountInRaw * 0.98,
      "yes",
    );
    buyRungs.push({
      index: r.index,
      market: r.market,
      yesMint: r.yesMint,
      seedBps: r.seedBps,
      curvePrice: price,
      usdcIn,
      amountInRaw,
      /* A compute probe must not fail on price movement. Production sizing
         keeps a real slippage bound — see sizeMinOut in lib/pmamm.ts. */
      minOut: 1,
      estOut: Math.floor(output),
    });
  }

  /* ---- per-rung cost, each alone with the whole budget ---- */
  log("");
  log("per-rung cost (one swap per transaction, full budget):");
  const perRung = [];
  for (const r of buyRungs) {
    const { groups } = await buildBuyGroups(client, owner, [r], CONFIG.usdcMint);
    const g = groups[0];
    /* Override the budget so a low assumption cannot truncate the measurement. */
    const ixs = [
      ComputeBudgetProgram.setComputeUnitLimit({ units: CU_MAX }),
      ...g.instructions.slice(1),
    ];
    const sim = await simulateGroup(connection, owner, ixs);
    if (sim.err) {
      log(`  rung ${r.index} (${r.seedBps}bps): FAILED ${JSON.stringify(sim.err)}`);
      log(sim.logs.slice(-6).join("\n"));
      continue;
    }
    const cu = sim.unitsConsumed || 0;
    perRung.push({ index: r.index, seedBps: r.seedBps, cu, bytes: g.sizeBytes });
    log(
      `  rung ${r.index}: price ${(r.curvePrice * 100).toFixed(2).padStart(6)}% ` +
        `seed ${String(r.seedBps).padStart(4)}bps  ` +
        `${cu.toLocaleString("en-US").padStart(9)} CU  ${g.sizeBytes}B`,
    );
  }

  if (perRung.length === 0) {
    log("no rung simulated cleanly — nothing to report");
    process.exitCode = 1;
    return;
  }

  const worst = Math.max(...perRung.map((p) => p.cu));
  const best = Math.min(...perRung.map((p) => p.cu));
  const total = perRung.reduce((n, p) => n + p.cu, 0);

  log("");
  log(`swap cost spans ${best.toLocaleString("en-US")}–${worst.toLocaleString("en-US")} CU`);
  log(`all ${perRung.length} rungs together: ${total.toLocaleString("en-US")} CU ` +
      `(limit ${CU_MAX.toLocaleString("en-US")} per transaction)`);
  log(`compute fits ~${Math.floor(CU_MAX / worst)} worst-case rungs per transaction`);

  /* ---- how the planner actually packs it ---- */
  const { groups, plan } = await buildBuyGroups(client, owner, buyRungs, CONFIG.usdcMint);
  log("");
  log(`planner: ${plan.transactions} transaction(s), sizes ${plan.sizes.join("/")}B ` +
      `(limit ${MAX_TX_BYTES})`);
  for (const g of groups) {
    const sim = await simulateGroup(connection, owner, g.instructions);
    log(
      `  ${g.label}: rungs [${g.rungIndexes.join(",")}] ${g.sizeBytes}B ` +
        (sim.err
          ? `FAILED ${JSON.stringify(sim.err)}`
          : `${(sim.unitsConsumed || 0).toLocaleString("en-US")} CU`),
    );
    if (!sim.err && send) {
      const sig = await client.sendIxs(g.instructions);
      log(`    sent https://solscan.io/tx/${sig}?cluster=devnet`);
    }
  }

  log("");
  log("Put the per-rung span and the transaction count in the README.");
}

main().catch((e) => {
  console.error(`measure-cu failed: ${e.message}`);
  process.exit(1);
});

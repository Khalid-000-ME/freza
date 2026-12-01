#!/usr/bin/env node
/**
 * keeper/demo.cjs — the end-to-end rehearsal, under 15 minutes.
 *
 *   node keeper/demo.cjs
 *
 * Creates a 10-minute SOL ladder (the on-chain floor is just over 300s), buys a lock
 * from the keeper wallet, measures the real compute units at 5 rungs, waits for
 * expiry, resolves from the oracle, claims, and prints what arrived.
 *
 * SOL is the TEST HARNESS, not the pitch: it is the only tenor short enough to
 * settle on camera. The product is fares and remittance.
 */
const { PublicKey } = require("@solana/web3.js");
const { getAssociatedTokenAddressSync } = require("@solana/spl-token");
const { requireAsset, DEMO_TENOR_SECS } = require("../config/assets.cjs");
const pricing = require("../lib/pricing-core.cjs");
const { CONFIG } = require("../config/runtime.cjs");
const { buildBuyGroups, simulateGroup } = require("../lib/buy.cjs");
const {
  makeClient,
  loadProducts,
  saveProducts,
  appendResolutionLog,
  pythSpot,
  checkObservation,
  arg,
  log,
} = require("./common.cjs");

const NOTIONAL = Number(arg("notional", 200));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const { client, connection, keypair } = makeClient();
  const owner = keypair.publicKey;
  const asset = requireAsset(String(arg("asset", "sol")));
  const secs = Number(arg("secs", DEMO_TENOR_SECS));
  if (secs <= 300) {
    throw new Error(
      `durationSecs must be > 300 (on-chain floor is strictly greater; ` +
        `use >= ${CONFIG.recommendedMinDurationSecs})`,
    );
  }

  log(`demo: ${asset.id}, ${secs}s tenor, notional ${NOTIONAL}, keeper ${owner.toBase58()}`);

  /* ---------- 1. spot ---------- */
  const obs = await pythSpot(asset.source.feedId);
  const guard = checkObservation(obs);
  if (!guard.ok) throw new Error(`bad spot: ${guard.reason}`);
  log(`spot ${obs.price} (pyth, publishTime ${obs.publishTime})`);

  /* ---------- 2. ladder ---------- */
  const ladder = pricing.buildLadder({
    spot: obs.price,
    sigma: asset.sigma,
    days: secs / 86400,
    notional: NOTIONAL,
    cap: asset.cap,
    rungCount: asset.rungCount,
    direction: asset.direction,
    loadBps: CONFIG.loadBps,
  });
  log(
    `ladder: ${ladder.rungs.length} rungs, rungNotional ${ladder.rungNotional.toFixed(2)}, ` +
      `fair ${ladder.fairPremium.toFixed(4)}, quoted ${ladder.quotedPremium.toFixed(4)} ` +
      `(${(ladder.pctOfNotional * 100).toFixed(2)}% of notional)`,
  );

  /* ---------- 3. create markets ---------- */
  const createdTs = Math.floor(Date.now() / 1000);
  const rungs = [];
  for (const r of ladder.rungs) {
    const seedBps = pricing.seedPriceBps(r.digital, CONFIG.loadBps);
    const created = await client.send.createMarket({
      name: `demo ${asset.id} K=${r.strike.toFixed(4)}`.slice(0, 64),
      durationSecs: secs,
      initialPriceBps: seedBps,
      depositUsdc: Math.max(5, Math.round(20 * r.digital * 100) / 100),
    });
    const pda = new PublicKey(created.marketPda);
    rungs.push({
      index: r.index,
      strike: r.strike,
      market: created.marketPda,
      marketId: created.marketId,
      yesMint: client.yesMint(pda).toBase58(),
      noMint: client.noMint(pda).toBase58(),
      seededPriceBps: seedBps,
      fairDigitalAtCreation: r.digital,
      createTx: created.signature,
    });
    log(`  rung ${r.index}: K=${r.strike.toFixed(4)} seed=${seedBps}bps market ${created.marketPda}`);
  }

  const product = {
    id: `demo-${asset.id}-${createdTs}`,
    assetId: asset.id,
    class: asset.class,
    direction: asset.direction,
    label: `${asset.label} (demo, ${Math.round(secs / 60)} min)`,
    sourceKind: "pyth",
    priceCurrency: asset.priceCurrency,
    tenorDays: secs / 86400,
    createdTs,
    expiryTs: createdTs + secs,
    spotAtCreation: obs.price,
    spotObservation: obs,
    sigma: asset.sigma,
    cap: asset.cap,
    rungCount: asset.rungCount,
    rungs,
    status: "open",
  };
  const products = loadProducts();
  products.push(product);
  saveProducts(products);

  /* ---------- 4. buy, with a real CU measurement ---------- */
  const buyRungs = [];
  for (const r of rungs) {
    const market = await client.fetchMarket(new PublicKey(r.market));
    const nowSecs = Math.floor(Date.now() / 1000);
    const { i80f48ToNumber, priceFromReserves, estimateSwapOutput } = require("@pm-amm/sdk/math");
    const lEff = i80f48ToNumber(market.lZero) * Math.sqrt(Math.max(market.endTs.toNumber() - nowSecs, 1));
    const price = priceFromReserves(i80f48ToNumber(market.reserveYes), i80f48ToNumber(market.reserveNo), lEff);
    // Buy `rungNotional` YES tokens; only 0.98 of the USDC reaches the curve.
    const usdcIn = (ladder.rungNotional * price) / 0.98;
    const amountInRaw = pricing.toRaw(usdcIn);
    const { output } = estimateSwapOutput(
      i80f48ToNumber(market.reserveYes),
      i80f48ToNumber(market.reserveNo),
      lEff,
      amountInRaw * 0.98,
      "yes",
    );
    buyRungs.push({
      index: r.index,
      market: r.market,
      yesMint: r.yesMint,
      usdcIn,
      amountInRaw,
      minOut: Math.max(1, Math.floor(output * 0.99)),
    });
    log(`  rung ${r.index}: curve ${(price * 100).toFixed(2)}% -> pay ${usdcIn.toFixed(4)} USDC`);
  }

  const totalPaid = buyRungs.reduce((n, r) => n + r.usdcIn, 0);
  log(`premium to pay: ${totalPaid.toFixed(4)} USDC (${((totalPaid / NOTIONAL) * 100).toFixed(2)}%)`);

  const { groups } = await buildBuyGroups(client, owner, buyRungs, CONFIG.usdcMint);
  for (const g of groups) {
    const sim = await simulateGroup(connection, owner, g.instructions);
    log(`  simulate ${g.label}: unitsConsumed=${sim.unitsConsumed} err=${JSON.stringify(sim.err)}`);
    if (sim.err) {
      log(`  simulation logs:\n${sim.logs.slice(-12).join("\n")}`);
      throw new Error("buy simulation failed — not sending");
    }
    const sig = await client.sendIxs(g.instructions);
    log(`  buy ${g.label} sent: ${sig}`);
  }

  /* ---------- 5. wait for expiry ---------- */
  const waitMs = (product.expiryTs - Math.floor(Date.now() / 1000) + 15) * 1000;
  log(`waiting ${Math.ceil(waitMs / 1000)}s for expiry…`);
  await sleep(Math.max(waitMs, 0));

  /* ---------- 6. resolve ---------- */
  const settle = await pythSpot(asset.source.feedId, product.expiryTs);
  const g2 = checkObservation(settle, product.expiryTs);
  if (!g2.ok) throw new Error(`refusing to resolve: ${g2.reason}`);
  log(`settlement ${settle.price} (publishTime ${settle.publishTime})`);

  product.settlement = settle;
  product.resolutionLog = [];
  for (const r of rungs) {
    const side = pricing.settlementSide(settle.price, r.strike, product.direction);
    const tx = await client.send.resolveMarket(new PublicKey(r.market), side);
    product.resolutionLog.push({ rung: r.index, obs: settle, side, tx });
    appendResolutionLog({
      productId: product.id,
      assetId: product.assetId,
      direction: product.direction,
      strike: r.strike,
      rung: r.index,
      obs: settle,
      side,
      tx,
      resolvedAt: Math.floor(Date.now() / 1000),
    });
    log(`  rung ${r.index} K=${r.strike.toFixed(4)} -> ${side.toUpperCase()}`);
  }
  product.status = "resolved";
  saveProducts(loadProducts().map((p) => (p.id === product.id ? product : p)));

  /* ---------- 7. claim ---------- */
  const expectedPayout = pricing.payout(
    settle.price,
    rungs.map((r) => r.strike),
    ladder.rungNotional,
    product.direction,
  );
  log(`expected payout: ${expectedPayout.toFixed(4)} USDC`);

  const usdcAta = getAssociatedTokenAddressSync(new PublicKey(CONFIG.usdcMint), owner);
  const before = Number((await connection.getTokenAccountBalance(usdcAta)).value.amount);

  for (const r of rungs) {
    const side = pricing.settlementSide(settle.price, r.strike, product.direction);
    if (side !== "yes") continue;
    const sig = await client.send.claimWinnings(new PublicKey(r.market));
    log(`  claimed rung ${r.index}: ${sig}`);
  }

  const after = Number((await connection.getTokenAccountBalance(usdcAta)).value.amount);
  log(`USDC delta: ${pricing.toHuman(after - before).toFixed(6)} (expected ${expectedPayout.toFixed(6)})`);
  log("demo complete. Record the measured CU number in the README.");
}

main().catch((e) => {
  console.error(`demo failed: ${e.message}`);
  process.exit(1);
});

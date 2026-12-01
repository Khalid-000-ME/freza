#!/usr/bin/env node
/**
 * keeper/prove-claim.cjs — prove the claim instruction works, deterministically.
 *
 *   node keeper/prove-claim.cjs
 *
 * Settling a real product only exercises `claimWinnings` when the price happens
 * to move the right way, which is a coin toss and a poor way to test a payout
 * path. This creates ONE market, buys YES, resolves it YES as the market's own
 * authority, claims, and checks that the mUSDC received equals the YES burned.
 *
 * It is a PROBE, not a product: the market is named "claim-probe", it has no
 * strike and no underlying, no user ever holds it, and nothing is written to
 * data/products.json or the public settlement log. Resolving it is not a price
 * judgement — there is no price involved.
 */
const { PublicKey } = require("@solana/web3.js");
const { getAssociatedTokenAddressSync } = require("@solana/spl-token");
const pricing = require("../lib/pricing-core.cjs");
const { CONFIG } = require("../config/runtime.cjs");
const { sizeAndSimulate } = require("../lib/buy.cjs");
const { makeClient, arg, log } = require("./common.cjs");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const secs = Number(arg("secs", CONFIG.recommendedMinDurationSecs));
  const cover = Number(arg("cover", 5)); // YES tokens to buy
  const { client, connection, keypair } = makeClient();
  const owner = keypair.publicKey;

  log(`keeper ${owner.toBase58()}`);
  log(`claim probe: one market, ${secs}s, buying ${cover} YES`);

  const created = await client.send.createMarket({
    name: `claim-probe ${Date.now()}`,
    durationSecs: secs,
    initialPriceBps: 5000,
    depositUsdc: 60,
  });
  const market = new PublicKey(created.marketPda);
  const yesMint = client.yesMint(market);
  log(`  market ${created.marketPda}`);

  const { groups, sized } = await sizeAndSimulate(
    client,
    connection,
    owner,
    [{ index: 0, market: created.marketPda, yesMint: yesMint.toBase58(), targetTokens: cover }],
    CONFIG.usdcMint,
  );
  log(
    `  sized: pay ${sized[0].usdcIn.toFixed(4)} mUSDC at ${(sized[0].curvePrice * 100).toFixed(2)}%, ` +
      `floor ${sized[0].floorTokens.toFixed(4)}, ${(sized[0].unitsConsumed || 0).toLocaleString("en-US")} CU`,
  );

  const yesAta = getAssociatedTokenAddressSync(yesMint, owner);
  const usdcAta = getAssociatedTokenAddressSync(new PublicKey(CONFIG.usdcMint), owner);
  const raw = async (ata) =>
    connection
      .getTokenAccountBalance(ata)
      .then((b) => Number(b.value.amount))
      .catch(() => 0);

  for (const g of groups) {
    const sig = await client.sendIxs(g.instructions);
    log(`  bought: ${sig}`);
  }

  const yesHeld = await raw(yesAta);
  log(`  holding ${pricing.toHuman(yesHeld).toFixed(6)} YES`);
  if (yesHeld <= 0) throw new Error("bought nothing — cannot test the claim path");

  const market0 = await client.fetchMarket(market);
  const until = market0.endTs.toNumber() + 15;
  const sleepFor = Math.max((until - Math.floor(Date.now() / 1000)) * 1000, 0);
  log(`  waiting ${Math.ceil(sleepFor / 1000)}s for expiry…`);
  await sleep(sleepFor);

  /* The probe's authority resolves it YES. No price is being judged: there is
     no underlying, and this market is not a product. */
  const resolveSig = await client.send.resolveMarket(market, "yes");
  log(`  resolved YES (probe, not a settlement): ${resolveSig}`);

  const usdcBefore = await raw(usdcAta);
  const claimSig = await client.send.claimWinnings(market);
  const usdcAfter = await raw(usdcAta);
  const yesAfter = await raw(yesAta);

  const received = pricing.toHuman(usdcAfter - usdcBefore);
  const burned = pricing.toHuman(yesHeld - yesAfter);

  log(`  claimed: ${claimSig}`);
  log("");
  log(`  YES burned     ${burned.toFixed(6)}`);
  log(`  mUSDC received ${received.toFixed(6)}`);
  log(`  paid for cover ${sized[0].usdcIn.toFixed(6)}`);
  log(
    `  one YES paid one mUSDC: ${Math.abs(received - burned) < 1e-6 ? "YES — claim path proven" : "NO — MISMATCH, investigate"}`,
  );
  log(`  https://solscan.io/tx/${claimSig}?cluster=devnet`);
}

main().catch((e) => {
  console.error(`prove-claim failed: ${e.message}`);
  process.exit(1);
});

#!/usr/bin/env node
/**
 * keeper/claim.cjs — claim winnings for the keeper wallet.
 *
 *   node keeper/claim.cjs                       # every resolved product
 *   node keeper/claim.cjs --product <id>
 *
 * Users claim from the browser; this is the same path for the wallet that runs
 * the demo, so a settlement can be proven end to end from the command line.
 *
 * It only touches rungs that resolved YES and that this wallet actually holds,
 * and it reports the mUSDC delta against what the ladder said it should pay —
 * if those two disagree, something is wrong and we want to see it.
 */
const { PublicKey } = require("@solana/web3.js");
const { getAssociatedTokenAddressSync } = require("@solana/spl-token");
const pricing = require("../lib/pricing-core.cjs");
const { CONFIG } = require("../config/runtime.cjs");
const { makeClient, loadProducts, arg, log } = require("./common.cjs");

async function main() {
  const only = arg("product");
  const { client, connection, keypair } = makeClient();
  const owner = keypair.publicKey;
  log(`keeper ${owner.toBase58()}`);

  const products = loadProducts().filter(
    (p) => p.status === "resolved" && (!only || p.id === only),
  );
  if (products.length === 0) {
    log("no resolved products to claim");
    return;
  }

  const usdcAta = getAssociatedTokenAddressSync(new PublicKey(CONFIG.usdcMint), owner);
  const balance = async () =>
    connection
      .getTokenAccountBalance(usdcAta)
      .then((b) => Number(b.value.amount))
      .catch(() => 0);

  for (const product of products) {
    const settlement = product.settlement && product.settlement.price;
    if (!settlement) {
      log(`${product.id}: resolved but carries no settlement observation — skipping`);
      continue;
    }

    log(`${product.id} (${product.direction}) settled at ${settlement}`);

    let expected = 0;
    let claimed = 0;
    const before = await balance();

    for (const rung of product.rungs) {
      const side = pricing.settlementSide(settlement, rung.strike, product.direction);
      const ata = getAssociatedTokenAddressSync(new PublicKey(rung.yesMint), owner);
      const held = await connection
        .getTokenAccountBalance(ata)
        .then((b) => Number(b.value.uiAmount || 0))
        .catch(() => 0);

      if (side !== "yes") {
        log(`  rung ${rung.index} K=${rung.strike.toFixed(4)} NO  — holds ${held.toFixed(6)}, nothing to claim`);
        continue;
      }
      if (held <= 0) {
        log(`  rung ${rung.index} K=${rung.strike.toFixed(4)} YES — holds nothing`);
        continue;
      }

      expected += held;
      try {
        const sig = await client.send.claimWinnings(new PublicKey(rung.market));
        claimed += 1;
        log(`  rung ${rung.index} K=${rung.strike.toFixed(4)} YES — claimed ${held.toFixed(6)}  ${sig}`);
      } catch (e) {
        log(`  rung ${rung.index}: claim failed — ${String(e.message).slice(0, 160)}`);
      }
    }

    const after = await balance();
    const delta = pricing.toHuman(after - before);
    log(
      `  claimed ${claimed} rung(s): mUSDC delta ${delta.toFixed(6)} ` +
        `(cover held on winning rungs: ${expected.toFixed(6)})`,
    );
    if (claimed > 0 && Math.abs(delta - expected) > 1e-6) {
      log(`  ! delta does not match the cover held — investigate`);
    }
  }
}

main().catch((e) => {
  console.error(`claim failed: ${e.message}`);
  process.exit(1);
});

#!/usr/bin/env node
/**
 * keeper/index-traction.cjs — build data/stats.json for /stats.
 *
 * Splits team wallets from outside wallets. We never present our own test
 * volume as organic: team wallets are listed in data/team-wallets.json and the
 * split is shown on the page.
 */
const path = require("node:path");
const { Connection, PublicKey } = require("@solana/web3.js");
const { CONFIG, assertDevnet } = require("../config/runtime.cjs");
const { loadProducts, readJson, writeJson, STATS_PATH, DATA, log } = require("./common.cjs");

async function main() {
  assertDevnet();
  const connection = new Connection(CONFIG.rpcUrl, "confirmed");
  const team = new Set(readJson(path.join(DATA, "team-wallets.json"), { wallets: [] }).wallets);
  const products = loadProducts();

  const stats = {
    updatedTs: Math.floor(Date.now() / 1000),
    cluster: "devnet",
    products: products.length,
    marketsCreated: products.reduce((n, p) => n + p.rungs.length, 0),
    rungsResolved: products.reduce((n, p) => n + (p.resolutionLog ? p.resolutionLog.length : 0), 0),
    productsResolved: products.filter((p) => p.status === "resolved").length,
    byClass: {},
    locksSold: 0,
    premiumCollected: 0,
    outstandingExposure: 0,
    wallets: { team: 0, outside: 0 },
    teamWallets: [...team],
    holdersByProduct: [],
  };

  for (const p of products) {
    stats.byClass[p.class] = (stats.byClass[p.class] || 0) + 1;
  }

  const outside = new Set();
  const teamSeen = new Set();
  const locks = new Set();

  for (const p of products) {
    if (p.status === "resolved") continue;
    for (const rung of p.rungs) {
      let holders;
      try {
        holders = await connection.getTokenLargestAccounts(new PublicKey(rung.yesMint));
      } catch (e) {
        log(`  ! ${p.id} rung ${rung.index}: ${e.message}`);
        continue;
      }
      for (const acc of holders.value) {
        const amount = Number(acc.uiAmount || 0);
        if (amount <= 0) continue;
        let owner;
        try {
          const info = await connection.getParsedAccountInfo(acc.address);
          owner = info.value?.data?.parsed?.info?.owner;
        } catch {
          continue;
        }
        if (!owner) continue;
        // The market vault and the keeper's LP position are not users.
        if (owner === rung.market) continue;
        if (team.has(owner)) teamSeen.add(owner);
        else outside.add(owner);

        // A "lock" is one wallet in one product, however many steps it bought.
        locks.add(`${owner}:${p.id}`);
        // Worst case we owe 1 USDC per winning YES token.
        stats.outstandingExposure += amount;
        const step = p.cap / p.rungCount;
        stats.holdersByProduct.push({
          productId: p.id,
          rung: rung.index,
          owner,
          yesTokens: amount,
          impliedNotional: amount / step,
          team: team.has(owner),
        });
      }
    }
  }

  stats.locksSold = locks.size;
  stats.wallets.team = teamSeen.size;
  stats.wallets.outside = outside.size;
  writeJson(STATS_PATH, stats);
  log(
    `stats: ${stats.marketsCreated} markets, ${stats.rungsResolved} rungs resolved, ` +
      `${stats.wallets.outside} outside wallets, ${stats.wallets.team} team wallets`,
  );
}

main().catch((e) => {
  console.error(`index-traction failed: ${e.message}`);
  process.exit(1);
});

#!/usr/bin/env node
/**
 * keeper/settle-auto.cjs — settle every hold on time, with no one at the keyboard.
 *
 *   node keeper/settle-auto.cjs --once     # one pass (for cron / launchd)
 *   node keeper/settle-auto.cjs            # loop, one pass every 10 minutes
 *
 * Each pass, for every product, follows lib/settlement.cjs:
 *
 *   attest  inside 11:00-13:00 UTC on expiry day with no reading: record one.
 *           Live reads only when SETTLE_FARE_SOURCE=serpapi (one Google Flights
 *           search per route per expiry, shared by its rise and drop sides).
 *           Otherwise it logs the manual command and waits for an operator.
 *   settle  resolve every rung from the reading closest to 12:00 UTC.
 *   refund  no valid reading by expiry + 24h: pay holders their fee back and
 *           close the markets (keeper/refund.cjs).
 *
 * Saved snapshots are never used here: they would settle on an old fare.
 * Safe to run as often as you like; every step is idempotent.
 */
const { requireAsset, feedOf } = require("../config/assets.cjs");
const { settlementAction } = require("../lib/settlement.cjs");
const { makeClient, loadProducts, saveProducts, arg, log } = require("./common.cjs");
const { verifiedReadings, resolveProduct } = require("./resolve.cjs");
const { attestOne } = require("./attest.cjs");
const { refundProduct } = require("./refund.cjs");

const PASS_SECS = 600;

async function pass(ctx) {
  const now = Math.floor(Date.now() / 1000);
  const products = loadProducts();
  const attestedFeeds = new Set();
  let changed = false;

  for (const product of products) {
    const asset = requireAsset(product.assetId);
    const decision = settlementAction(product, verifiedReadings(asset.id), now);
    if (decision.action === "done") continue;
    if (decision.action === "wait") {
      if (now >= product.expiryTs - 3600) log(`${product.id}: wait — ${decision.reason}`);
      continue;
    }

    if (decision.action === "attest") {
      const feed = feedOf(asset);
      if (attestedFeeds.has(feed)) continue;
      if (process.env.SETTLE_FARE_SOURCE !== "serpapi") {
        log(
          `${product.id}: needs a settlement reading now. Set SETTLE_FARE_SOURCE=serpapi to record it ` +
            `automatically, or run:\n  node keeper/attest.cjs --asset ${feed} --manual --price <fare> --screenshot <file>`,
        );
        continue;
      }
      try {
        await attestOne(requireAsset(feed), { kind: "serpapi" });
        attestedFeeds.add(feed);
      } catch (e) {
        log(`${product.id}: reading failed (${e.message}), retrying next pass`);
      }
      continue;
    }

    if (decision.action === "settle") {
      if (await resolveProduct(ctx.client, product)) changed = true;
      continue;
    }

    if (decision.action === "refund") {
      try {
        await refundProduct(ctx, product, products, decision.reason);
      } catch (e) {
        log(`${product.id}: refund paused (${e.message}), retrying next pass`);
      }
    }
  }
  if (changed) saveProducts(products);
}

async function main() {
  const ctx = makeClient();
  log(`keeper ${ctx.keypair.publicKey.toBase58()} · auto-settle · live readings ${process.env.SETTLE_FARE_SOURCE === "serpapi" ? "on" : "off"}`);
  if (arg("once", false) !== false) return pass(ctx);
  for (;;) {
    await pass(ctx).catch((e) => log(`pass failed: ${e.message}`));
    await new Promise((r) => setTimeout(r, PASS_SECS * 1000));
  }
}

main().catch((e) => {
  console.error(`settle-auto failed: ${e.message}`);
  process.exit(1);
});

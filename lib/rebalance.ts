import { readFileSync } from "node:fs";
import path from "node:path";
import { Keypair, PublicKey, Transaction, VersionedTransaction } from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { AnchorProvider } from "@anchor-lang/core";
import { CONFIG } from "@/config";
import { requireAsset } from "@/config/assets";
import { bookingCurveDrift, digital } from "@/lib/pricing";
import { clientFromProvider, connection, marketPrice } from "@/lib/pmamm";
import { loadProducts, onSale, type LockProduct } from "@/lib/products";
import { sourceFor } from "@/lib/sources/registry";

/*
 * Buying cover pushes a step's price up, and nothing pushes it back, so after
 * enough freezes a route costs more than it is worth and stops selling. The
 * rebalancer brings each step back to the price Freza means to sell at: it sells
 * cover the desk holds from bookings first, and buys the other side when it has
 * none. Small trades, re-reading the price after each, with a budget per run.
 */

/** Act only when a step is this far above its target price. */
const BAND = 0.05;
/** One trade, in mUSDC or cover tokens. */
const CHUNK = 1;
/** Trades per step per run, and mUSDC spent per run across everything. */
const MAX_TRADES = 15;
const BUDGET = 30;

export type StepReport = { product: string; step: number; target: number; before: number; after: number; trades: string[] };

function loadDesk(): Keypair {
  const file = path.resolve(process.cwd(), CONFIG.keeperKeypair);
  return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(file, "utf8"))));
}

function deskClient(desk: Keypair) {
  const sign = <T extends Transaction | VersionedTransaction>(tx: T): T => {
    if (tx instanceof VersionedTransaction) tx.sign([desk]);
    else tx.partialSign(desk);
    return tx;
  };
  const wallet = {
    publicKey: desk.publicKey,
    payer: desk,
    signTransaction: async <T extends Transaction | VersionedTransaction>(tx: T) => sign(tx),
    signAllTransactions: async <T extends Transaction | VersionedTransaction>(txs: T[]) => txs.map(sign),
  };
  return clientFromProvider(new AnchorProvider(connection(), wallet, { commitment: "confirmed" }));
}

/** The price each step should sell at: fair value plus Freza's loading, as quotes use. */
async function targets(product: LockProduct, now: number) {
  const asset = requireAsset(product.assetId);
  const obs = await sourceFor(product.assetId).getSpot(product.assetId);
  const years = Math.max(product.expiryTs - now, 0) / 86400 / 365;
  const departs = Date.parse(`${asset.fareQuery.departureDate}T00:00:00Z`) / 1000;
  const drift = bookingCurveDrift((departs - now) / 86400, (departs - product.expiryTs) / 86400);
  return product.rungs.map(
    (r) => digital(obs.price, r.strike, product.sigma, years, product.direction, drift) * (1 + CONFIG.loadBps / 10_000),
  );
}

export async function rebalance({ dryRun = false } = {}): Promise<StepReport[]> {
  const now = Math.floor(Date.now() / 1000);
  const desk = loadDesk();
  const client = deskClient(desk);
  const conn = connection();
  const reports: StepReport[] = [];
  let spent = 0;

  for (const product of (await loadProducts()).filter((p) => onSale(p, now))) {
    const goal = await targets(product, now);
    for (const r of product.rungs) {
      const market = new PublicKey(r.market);
      const read = async () => {
        const m = await client.fetchMarket(market);
        return m && !m.resolved ? marketPrice(m, Math.floor(Date.now() / 1000)) : null;
      };
      const before = await read();
      if (before === null) continue;
      const target = goal[r.index];
      const report: StepReport = { product: product.id, step: r.index + 1, target, before, after: before, trades: [] };
      reports.push(report);

      let price = before;
      for (let i = 0; i < MAX_TRADES && price > target * (1 + BAND); i++) {
        const yesAta = getAssociatedTokenAddressSync(new PublicKey(r.yesMint), desk.publicKey);
        const held = await conn.getTokenAccountBalance(yesAta).then((b) => Number(b.value.uiAmount ?? 0)).catch(() => 0);
        if (dryRun) {
          report.trades.push(held >= CHUNK ? `would sell ${CHUNK} cover` : `would buy ${CHUNK} mUSDC of the other side`);
          break;
        }
        if (held >= CHUNK) {
          await client.send.swap(market, "yesToUsdc", CHUNK * 1e6, 0);
          report.trades.push(`sold ${CHUNK} cover`);
        } else {
          if (spent + CHUNK > BUDGET) break;
          await client.send.swap(market, "usdcToNo", CHUNK * 1e6, 0);
          spent += CHUNK;
          report.trades.push(`bought ${CHUNK} mUSDC of the other side`);
        }
        price = (await read()) ?? price;
      }
      report.after = price;
    }
  }
  return reports;
}

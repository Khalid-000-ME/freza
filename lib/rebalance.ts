import { type Keypair, PublicKey, Transaction, VersionedTransaction } from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { AnchorProvider } from "@anchor-lang/core";
import { CONFIG } from "@/config";
import { requireAsset } from "@/config/assets";
import { bookingCurveDrift, digital } from "@/lib/pricing";
import { clientFromProvider, connection, marketPrice } from "@/lib/pmamm";
import { loadProducts, onSale, type LockProduct } from "@/lib/products";
import { sourceFor } from "@/lib/sources/registry";
import { loadDesk } from "@/lib/deskKeypair";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

/*
 * Buying cover pushes a step's price up, and nothing pushes it back, so after
 * enough freezes a route costs more than it is worth and stops selling. The
 * rebalancer brings each step back to the price Freza means to sell at: it sells
 * cover the desk holds from bookings first, and buys the other side when it has
 * none. Small trades, re-reading the price after each.
 *
 * Buying the other side spends the desk's reserve, which also pays customers at
 * booking. So the spending is capped three ways: per hold per run (so every hold
 * gets its turn, not just the first), per day across all runs, and never below a
 * floor that keeps the reserve for payouts.
 */

/** Act only when a step is this far above its target price. */
const BAND = 0.05;
/** One trade, in mUSDC or cover tokens. */
const CHUNK = 1;
/** Trades per step per run. */
const MAX_TRADES = 15;
/** mUSDC spent per hold per run. */
const HOLD_BUDGET = Number(process.env.REBALANCE_HOLD_BUDGET ?? 10);
/** mUSDC spent per day, across every run. */
const DAILY_BUDGET = Number(process.env.REBALANCE_DAILY_BUDGET ?? 60);
/** Never spend the reserve below this: payouts at booking come first. */
const FLOOR = Number(process.env.REBALANCE_FLOOR ?? 300);

/* What the rebalancer spent in the last day, on disk so restarts and separate runs share it. */
const SPEND_LOG = path.join(process.cwd(), "data", "rebalance-spend.json");
type Spend = { at: number; amount: number };
async function spentToday(): Promise<Spend[]> {
  const since = Date.now() - 86_400_000;
  return readFile(SPEND_LOG, "utf8")
    .then((t) => (JSON.parse(t) as Spend[]).filter((s) => s.at >= since))
    .catch(() => []);
}

export type StepReport = { product: string; step: number; target: number; before: number; after: number; trades: string[] };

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
  const log = await spentToday();
  let todayLeft = DAILY_BUDGET - log.reduce((s, x) => s + x.amount, 0);
  const usdc = getAssociatedTokenAddressSync(new PublicKey(CONFIG.usdcMint), desk.publicKey);
  let reserve = await conn.getTokenAccountBalance(usdc).then((b) => Number(b.value.uiAmount ?? 0));
  /** Can the desk spend one more chunk on this hold? Says why not, for the report. */
  const blocked = (holdSpent: number) =>
    holdSpent + CHUNK > HOLD_BUDGET
      ? "hold's budget for this run used"
      : CHUNK > todayLeft
        ? "today's budget used"
        : reserve - CHUNK < FLOOR
          ? "reserve at its floor"
          : null;

  for (const product of (await loadProducts()).filter((p) => onSale(p, now))) {
    const goal = await targets(product, now);
    let holdSpent = 0;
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
        const stop = held >= CHUNK ? null : blocked(holdSpent);
        if (dryRun) {
          report.trades.push(held >= CHUNK ? `would sell ${CHUNK} cover` : (stop ?? `would buy ${CHUNK} mUSDC of the other side`));
          break;
        }
        if (held >= CHUNK) {
          await client.send.swap(market, "yesToUsdc", CHUNK * 1e6, 0);
          report.trades.push(`sold ${CHUNK} cover`);
        } else {
          if (stop) {
            report.trades.push(`stopped: ${stop}`);
            break;
          }
          await client.send.swap(market, "usdcToNo", CHUNK * 1e6, 0);
          holdSpent += CHUNK;
          todayLeft -= CHUNK;
          reserve -= CHUNK;
          log.push({ at: Date.now(), amount: CHUNK });
          await writeFile(SPEND_LOG, JSON.stringify(log));
          report.trades.push(`bought ${CHUNK} mUSDC of the other side`);
        }
        price = (await read()) ?? price;
      }
      report.after = price;
    }
  }
  return reports;
}

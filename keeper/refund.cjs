/**
 * keeper/refund.cjs — the fallback when a hold can never be settled.
 *
 * pm-AMM binary markets have no on-chain void: a market can only resolve YES or
 * NO. If no valid fare reading was recorded around 12:00 UTC on the expiry day,
 * settling either way would be a guess. Instead the keeper:
 *
 *   1. marks the product "refunding" and saves it (so it can never flip back),
 *   2. finds every wallet holding YES tokens on each rung,
 *   3. works out what each paid for that rung from its own mUSDC movements in
 *      the transactions on that rung (bought minus sold back early),
 *   4. checks the keeper can cover every refund before paying anyone,
 *   5. pays each one from the keeper wallet, writing a ledger line after each
 *      transfer so a crash can never pay anyone twice,
 *   6. resolves every rung NO, so the refunded tokens cannot also pay out.
 *
 * Holders get back their fee. Nobody gets cover, because nobody knows the fare.
 */
const { PublicKey, Transaction, sendAndConfirmTransaction } = require("@solana/web3.js");
const {
  TOKEN_PROGRAM_ID,
  getAssociatedTokenAddressSync,
  createAssociatedTokenAccountIdempotentInstruction,
  createTransferInstruction,
} = require("@solana/spl-token");
const { CONFIG } = require("../config/runtime.cjs");
const { netPaid } = require("../lib/settlement.cjs");
const { appendResolutionLog, saveProducts, log } = require("./common.cjs");

const USDC_DECIMALS = 6;

/** Wallets (on-curve owners) holding YES tokens of a rung, excluding the keeper and program accounts. */
async function findHolders(connection, yesMint, keeper) {
  const accounts = await connection.getProgramAccounts(TOKEN_PROGRAM_ID, {
    filters: [{ dataSize: 165 }, { memcmp: { offset: 0, bytes: yesMint.toBase58() } }],
  });
  const out = [];
  for (const { pubkey, account } of accounts) {
    const owner = new PublicKey(account.data.subarray(32, 64));
    const amount = account.data.readBigUInt64LE(64);
    if (amount === 0n) continue;
    /* Pool vaults are owned by program addresses, which are off the curve. */
    if (!PublicKey.isOnCurve(owner.toBytes())) continue;
    if (owner.equals(keeper)) continue;
    out.push({ owner, tokenAccount: pubkey, amount });
  }
  return out;
}

/** What `owner` paid for this rung: their mUSDC changes in every transaction on their YES account. */
async function feePaid(connection, owner, tokenAccount) {
  const usdc = CONFIG.usdcMint;
  const sigs = await connection.getSignaturesForAddress(tokenAccount, { limit: 100 });
  const deltas = [];
  for (const s of sigs) {
    if (s.err) continue;
    const tx = await connection.getParsedTransaction(s.signature, { maxSupportedTransactionVersion: 0 });
    if (!tx || !tx.meta) continue;
    const pick = (list) =>
      (list || []).find((b) => b.mint === usdc && b.owner === owner.toBase58())?.uiTokenAmount.uiAmount ?? 0;
    deltas.push(pick(tx.meta.postTokenBalances) - pick(tx.meta.preTokenBalances));
  }
  return netPaid(deltas);
}

async function keeperUsdc(connection, keeper) {
  const ata = getAssociatedTokenAddressSync(new PublicKey(CONFIG.usdcMint), keeper);
  const b = await connection.getTokenAccountBalance(ata).catch(() => null);
  return Number(b?.value.uiAmount ?? 0);
}

async function pay(connection, keypair, to, amount) {
  const mint = new PublicKey(CONFIG.usdcMint);
  const from = getAssociatedTokenAddressSync(mint, keypair.publicKey);
  const dest = getAssociatedTokenAddressSync(mint, to);
  const raw = BigInt(Math.round(amount * 10 ** USDC_DECIMALS));
  const tx = new Transaction().add(
    createAssociatedTokenAccountIdempotentInstruction(keypair.publicKey, dest, to, mint),
    createTransferInstruction(from, dest, keypair.publicKey, raw),
  );
  return sendAndConfirmTransaction(connection, tx, [keypair], { commitment: "confirmed" });
}

/**
 * Refund every holder of `product`, then resolve its rungs NO. Idempotent:
 * safe to run again after a crash at any point.
 */
async function refundProduct({ connection, keypair, client }, product, products, reason) {
  if (product.status !== "refunding") {
    product.status = "refunding";
    product.refundReason = reason;
    product.refunds = product.refunds || [];
    saveProducts(products);
    log(`  ${product.id}: refunding (${reason})`);
  }

  /* Work out every refund first, so we never pay half and then run dry. */
  const owed = [];
  for (const rung of product.rungs) {
    const holders = await findHolders(connection, new PublicKey(rung.yesMint), keypair.publicKey);
    for (const h of holders) {
      const key = `${rung.index}:${h.owner.toBase58()}`;
      if (product.refunds.some((r) => r.key === key)) continue;
      const amount = await feePaid(connection, h.owner, h.tokenAccount);
      owed.push({ key, rung: rung.index, holder: h.owner, amount });
    }
  }
  const total = owed.reduce((s, o) => s + o.amount, 0);
  const have = await keeperUsdc(connection, keypair.publicKey);
  if (total > have) {
    throw new Error(`refunds total ${total.toFixed(2)} mUSDC but the keeper holds ${have.toFixed(2)}. Top it up and rerun.`);
  }

  for (const o of owed) {
    const tx = o.amount > 0 ? await pay(connection, keypair, o.holder, o.amount) : null;
    product.refunds.push({ key: o.key, rung: o.rung, holder: o.holder.toBase58(), amount: o.amount, tx });
    saveProducts(products);
    log(`  refunded ${o.amount.toFixed(6)} mUSDC to ${o.holder.toBase58()} for rung ${o.rung}${tx ? `  ${tx}` : ""}`);
  }

  /* Close the markets so the refunded tokens can never also pay out. */
  product.resolutionLog = product.resolutionLog || [];
  for (const rung of product.rungs) {
    if (product.resolutionLog.some((r) => r.rung === rung.index)) continue;
    const tx = await client.send.resolveMarket(new PublicKey(rung.market), "no");
    const entry = { rung: rung.index, side: "no", refunded: true, tx };
    product.resolutionLog.push(entry);
    saveProducts(products);
    appendResolutionLog({
      productId: product.id,
      assetId: product.assetId,
      direction: product.direction,
      strike: rung.strike,
      ...entry,
      reason,
      resolvedAt: Math.floor(Date.now() / 1000),
    });
  }

  product.status = "refunded";
  saveProducts(products);
  log(`  ${product.id}: refunded ${product.refunds.length} position(s), ${total.toFixed(2)} mUSDC this pass`);
}

module.exports = { refundProduct, findHolders, feePaid };

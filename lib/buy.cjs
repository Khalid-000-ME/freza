/**
 * Buy a lock: one swap per rung.
 *
 * §6.4 COMPUTE BUDGET. Each pm-AMM swap solves the invariant with on-chain
 * lookup tables, so a 5-rung buy is 5 swaps in one transaction. We always
 * simulate first, surface the measured CU, and fall back to two transactions
 * with a visible "1 of 2" state if one transaction will not fit.
 *
 * `ix.*` builders create NEITHER the CU budget NOR missing token accounts
 * (unlike `send.*`), so we add both ourselves.
 *
 * CJS so the keeper demo and the browser app share one buy path.
 */
const {
  ComputeBudgetProgram,
  PublicKey,
  Transaction,
} = require("@solana/web3.js");
const {
  createAssociatedTokenAccountIdempotentInstruction,
  getAssociatedTokenAddressSync,
} = require("@solana/spl-token");

const CU_PER_SWAP = 260_000;
const CU_BASE = 60_000;
const CU_MAX = 1_400_000;

/**
 * @param rungs [{ market, yesMint, usdcIn (human), amountInRaw, minOut }]
 * @returns { groups: [{ label, instructions }], estimatedCu }
 */
function planBuy(client, owner, rungs, collateralMint) {
  const ownerKey = new PublicKey(owner);
  const mint = new PublicKey(collateralMint);

  const maxPerTx = Math.max(1, Math.floor((CU_MAX - CU_BASE) / CU_PER_SWAP));
  const chunks = [];
  for (let i = 0; i < rungs.length; i += maxPerTx) chunks.push(rungs.slice(i, i + maxPerTx));

  return {
    estimatedCu: CU_BASE + CU_PER_SWAP * Math.min(rungs.length, maxPerTx),
    maxRungsPerTx: maxPerTx,
    chunks,
    ownerKey,
    mint,
  };
}

async function buildBuyGroups(client, owner, rungs, collateralMint) {
  const plan = planBuy(client, owner, rungs, collateralMint);
  const groups = [];

  for (let c = 0; c < plan.chunks.length; c++) {
    const chunk = plan.chunks[c];
    const instructions = [
      ComputeBudgetProgram.setComputeUnitLimit({
        units: CU_BASE + CU_PER_SWAP * chunk.length,
      }),
      // The user's collateral account must exist before the first swap.
      createAssociatedTokenAccountIdempotentInstruction(
        plan.ownerKey,
        getAssociatedTokenAddressSync(plan.mint, plan.ownerKey),
        plan.ownerKey,
        plan.mint,
      ),
    ];

    for (const r of chunk) {
      const yesMint = new PublicKey(r.yesMint);
      instructions.push(
        createAssociatedTokenAccountIdempotentInstruction(
          plan.ownerKey,
          getAssociatedTokenAddressSync(yesMint, plan.ownerKey),
          plan.ownerKey,
          yesMint,
        ),
      );
      instructions.push(
        await client.ix.swap({
          signer: plan.ownerKey,
          market: new PublicKey(r.market),
          direction: "usdcToYes",
          amountIn: r.amountInRaw,
          minOutput: r.minOut,
        }),
      );
    }

    groups.push({
      label: `${c + 1} of ${plan.chunks.length}`,
      rungIndexes: chunk.map((r) => r.index),
      instructions,
    });
  }

  return { groups, plan };
}

/**
 * ALWAYS simulate before signing, and record the measured CU in the README.
 * Returns { unitsConsumed, logs, err }.
 */
async function simulateGroup(connection, payer, instructions) {
  const tx = new Transaction();
  for (const ix of instructions) tx.add(ix);
  tx.feePayer = new PublicKey(payer);
  tx.recentBlockhash = (await connection.getLatestBlockhash()).blockhash;
  const sim = await connection.simulateTransaction(tx);
  return {
    unitsConsumed: sim.value.unitsConsumed || null,
    err: sim.value.err || null,
    logs: sim.value.logs || [],
  };
}

module.exports = { planBuy, buildBuyGroups, simulateGroup, CU_PER_SWAP, CU_BASE, CU_MAX };

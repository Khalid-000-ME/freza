/**
 * Buy a lock: one swap per rung.
 *
 * TWO limits bind here, and the tighter one is not the obvious one:
 *
 *   1. TRANSACTION SIZE — 1232 bytes. Each pm-AMM swap carries a long account
 *      list (market, both mints, vault, the user's three token accounts, the
 *      DAO and creator fee accounts, the token program), and an idempotent ATA
 *      creation per rung on top. Measured on devnet, five rungs in one legacy
 *      transaction serialise to ~1618 bytes and are rejected before they ever
 *      reach the runtime.
 *   2. COMPUTE — 1.4M units, and this is the binding one. A single swap costs
 *      567k-733k CU depending on where the market sits on the curve, so only
 *      ONE rung fits per transaction. Size (660 bytes per rung) never binds
 *      first.
 *
 * So the planner packs rungs by MEASURED serialised size and by compute
 * budget, and returns as many transactions as it takes with a visible
 * "1 of 2" label. `ix.*` builders add neither the compute budget nor missing
 * token accounts (unlike `send.*`), so we add both ourselves.
 *
 * CJS so the keeper and the browser share one buy path.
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

/**
 * MEASURED on devnet (keeper/measure-cu.cjs), one swap per transaction:
 *
 *   curve price   43.28%   17.12%   4.89%   1.03%   0.98%
 *   compute      567,431  648,806  663,865 733,304 731,355
 *
 * The invariant solve gets dearer as the market approaches the 1% tail, and a
 * five-rung ladder needs ~3.34M CU in total — 2.4x what one transaction may
 * use. So a ladder is bought across SEVERAL transactions, one rung each, not
 * the single transaction the design originally assumed.
 */
const CU_PER_SWAP = 760_000;
const CU_BASE = 60_000;
const CU_MAX = 1_400_000;

/** Solana's hard packet limit. We pack to a little under it. */
const MAX_TX_BYTES = 1232;
const TX_SIZE_SLACK = 32;

/** A blockhash is only needed to measure a serialised size. */
const DUMMY_BLOCKHASH = "11111111111111111111111111111111";

/**
 * Serialised byte length, or Infinity if it cannot be serialised at all.
 *
 * web3.js throws "Transaction too large: N > 1232" from serialize() rather
 * than returning N, so an oversized candidate has to be caught here and
 * reported as a size the packer can compare.
 */
function serializedSize(instructions, payer) {
  const tx = new Transaction();
  for (const ix of instructions) tx.add(ix);
  tx.feePayer = payer;
  tx.recentBlockhash = DUMMY_BLOCKHASH;
  try {
    return tx.serialize({ requireAllSignatures: false, verifySignatures: false }).length;
  } catch (e) {
    const m = /Transaction too large: (\d+)/.exec(String(e && e.message));
    return m ? Number(m[1]) : Number.POSITIVE_INFINITY;
  }
}

function cuIx(rungCount) {
  return ComputeBudgetProgram.setComputeUnitLimit({
    units: Math.min(CU_BASE + CU_PER_SWAP * rungCount, CU_MAX),
  });
}

/**
 * Instructions for one rung: make sure the user's token accounts exist, then
 * swap.
 *
 * BOTH the YES and the NO account are required. `swap` touches `user_no` even
 * on a usdcToYes buy and fails with AccountNotInitialized (3012) if it is
 * missing — `send.swap` hides this by creating ATAs for you, `ix.swap` does
 * not. Mints are derived from the market PDA so they cannot drift from the
 * market being swapped.
 */
async function rungInstructions(client, owner, rung) {
  const market = new PublicKey(rung.market);
  const mints = [client.yesMint(market), client.noMint(market)];
  return [
    ...mints.map((m) =>
      createAssociatedTokenAccountIdempotentInstruction(
        owner,
        getAssociatedTokenAddressSync(m, owner),
        owner,
        m,
      ),
    ),
    await client.ix.swap({
      signer: owner,
      market,
      direction: "usdcToYes",
      amountIn: rung.amountInRaw,
      minOutput: rung.minOut,
    }),
  ];
}

/**
 * Pack rungs into as few transactions as the size and compute limits allow.
 *
 * @param rungs [{ index, market, yesMint, usdcIn, amountInRaw, minOut }]
 * @returns { groups: [{ label, rungIndexes, instructions }], plan }
 */
async function buildBuyGroups(client, owner, rungs, collateralMint) {
  const ownerKey = new PublicKey(owner);
  const mint = new PublicKey(collateralMint);

  /* The collateral account must exist before the first swap of each tx. */
  const collateralIx = createAssociatedTokenAccountIdempotentInstruction(
    ownerKey,
    getAssociatedTokenAddressSync(mint, ownerKey),
    ownerKey,
    mint,
  );

  const built = [];
  for (const r of rungs) built.push({ rung: r, ixs: await rungInstructions(client, ownerKey, r) });

  const chunks = [];
  let current = [];

  const sizeOf = (entries) =>
    serializedSize(
      [cuIx(entries.length), collateralIx, ...entries.flatMap((e) => e.ixs)],
      ownerKey,
    );

  for (const entry of built) {
    const candidate = [...current, entry];
    const tooBig = sizeOf(candidate) > MAX_TX_BYTES - TX_SIZE_SLACK;
    const tooMuchCompute = CU_BASE + CU_PER_SWAP * candidate.length > CU_MAX;

    if (current.length > 0 && (tooBig || tooMuchCompute)) {
      chunks.push(current);
      current = [entry];
      /* One rung that cannot fit alone is unrecoverable here: say so loudly
         rather than sending something the runtime will reject. */
      if (sizeOf(current) > MAX_TX_BYTES - TX_SIZE_SLACK) {
        throw new Error(
          `rung ${entry.rung.index} does not fit in a transaction on its own ` +
            `(${sizeOf(current)} > ${MAX_TX_BYTES - TX_SIZE_SLACK} bytes); ` +
            `this needs address lookup tables`,
        );
      }
    } else {
      current = candidate;
    }
  }
  if (current.length > 0) chunks.push(current);

  const groups = chunks.map((entries, i) => ({
    label: `${i + 1} of ${chunks.length}`,
    rungIndexes: entries.map((e) => e.rung.index),
    instructions: [cuIx(entries.length), collateralIx, ...entries.flatMap((e) => e.ixs)],
  }));

  for (const g of groups) g.sizeBytes = serializedSize(g.instructions, ownerKey);

  return {
    groups,
    plan: {
      transactions: groups.length,
      maxRungsPerTx: Math.max(...groups.map((g) => g.rungIndexes.length)),
      estimatedCu: groups.reduce(
        (n, g) => n + CU_BASE + CU_PER_SWAP * g.rungIndexes.length,
        0,
      ),
      sizes: groups.map((g) => g.sizeBytes),
      ownerKey,
      mint,
    },
  };
}

/**
 * ALWAYS simulate before signing. Returns { unitsConsumed, logs, err }.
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

/**
 * What a rung costs and what cover it should deliver.
 *
 * Sizing is done off `priceFromReserves`, NOT `estimateSwapOutput`. Measured on
 * devnet: the curve price tracked the realised fill closely (quoted 43.32%,
 * realised 45.65% for a 4 mUSDC order against a 60 mUSDC pool), while
 * `estimateSwapOutput` returned ~9.5 tokens for a near-zero input on a market
 * that had already traded, so its absolute scale cannot carry either the
 * sizing or the slippage bound.
 *
 * IMPACT_ALLOWANCE is the depth-driven shortfall we expect to absorb, and it
 * is deliberately generous: a rejected buy costs the user a retry, while a
 * minOutput set too tight fails on chain with SlippageExceeded even when
 * nothing moved (a 1% bound did exactly that).
 */
const SWAP_FEE_RATE = 0.02;
const IMPACT_ALLOWANCE = 0.12;

function sizeRung(market, targetTokens, nowSecs, allowance) {
  const { i80f48ToNumber, priceFromReserves } = require("@pm-amm/sdk/math");
  const now = nowSecs || Math.floor(Date.now() / 1000);
  const lEff =
    i80f48ToNumber(market.lZero) * Math.sqrt(Math.max(market.endTs.toNumber() - now, 1));
  const curvePrice = priceFromReserves(
    i80f48ToNumber(market.reserveYes),
    i80f48ToNumber(market.reserveNo),
    lEff,
  );
  const usdcInHuman = (targetTokens * curvePrice) / (1 - SWAP_FEE_RATE);
  const tokensExpected = targetTokens * (1 - (allowance === undefined ? IMPACT_ALLOWANCE : allowance));
  return {
    amountInRaw: Math.floor(usdcInHuman * 1e6 + 1e-6),
    minOutRaw: Math.max(1, Math.floor(tokensExpected * 1e6 + 1e-6)),
    usdcInHuman,
    curvePrice,
    tokensExpected,
  };
}

/**
 * Size, simulate, and relax the floor only as far as the chain requires.
 *
 * A fixed `minOutput` allowance cannot be right for every rung: near the 1%
 * tail the invariant is steep enough that the realised fill falls further
 * short than a mid-curve rung ever would, and a floor set for the middle of
 * the ladder fails there with SlippageExceeded. Guessing a bigger constant
 * would hide the problem, so instead each rung is simulated at the tightest
 * floor and relaxed step by step only when the chain rejects it. The floor
 * that was actually used is reported, so the caller can show it.
 *
 * @param specs [{ index, market, yesMint, targetTokens }]
 * @returns { groups, sized } — one group per rung, all simulated clean
 */
async function sizeAndSimulate(
  client,
  connection,
  owner,
  specs,
  collateralMint,
  allowances = [IMPACT_ALLOWANCE, 0.25, 0.5, 0.8],
) {
  const groups = [];
  const sized = [];

  for (const spec of specs) {
    const market = await client.fetchMarket(new PublicKey(spec.market));
    if (!market) throw new Error(`market ${spec.market} not found`);

    let accepted = null;
    for (const allowance of allowances) {
      const s = sizeRung(market, spec.targetTokens, undefined, allowance);
      const rung = {
        index: spec.index,
        market: spec.market,
        yesMint: spec.yesMint,
        usdcIn: s.usdcInHuman,
        amountInRaw: s.amountInRaw,
        minOut: s.minOutRaw,
      };
      const built = await buildBuyGroups(client, owner, [rung], collateralMint);
      const group = built.groups[0];
      const sim = await simulateGroup(connection, owner, group.instructions);

      if (!sim.err) {
        accepted = {
          allowance,
          group,
          sizing: s,
          unitsConsumed: sim.unitsConsumed,
          floorTokens: s.minOutRaw / 1e6,
        };
        break;
      }
      /* Only a slippage rejection is worth relaxing for; anything else is a
         real failure and must surface. */
      const slippage = JSON.stringify(sim.err).includes("6007");
      if (!slippage) {
        throw new Error(
          `rung ${spec.index} simulation failed: ${JSON.stringify(sim.err)}\n` +
            sim.logs.slice(-6).join("\n"),
        );
      }
    }

    if (!accepted) {
      throw new Error(
        `rung ${spec.index}: no floor in [${allowances.join(", ")}] was accepted — ` +
          `the pool is too thin for ${spec.targetTokens} of cover`,
      );
    }

    groups.push({ ...accepted.group, label: "", rungIndexes: [spec.index] });
    sized.push({
      index: spec.index,
      allowance: accepted.allowance,
      usdcIn: accepted.sizing.usdcInHuman,
      curvePrice: accepted.sizing.curvePrice,
      floorTokens: accepted.floorTokens,
      unitsConsumed: accepted.unitsConsumed,
    });
  }

  groups.forEach((g, i) => (g.label = `${i + 1} of ${groups.length}`));
  return { groups, sized };
}

module.exports = {
  sizeAndSimulate,
  sizeRung,
  IMPACT_ALLOWANCE,
  buildBuyGroups,
  simulateGroup,
  serializedSize,
  CU_PER_SWAP,
  CU_BASE,
  CU_MAX,
  MAX_TX_BYTES,
};

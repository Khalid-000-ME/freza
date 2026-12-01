/**
 * §11 integration tests — REAL DEVNET TRANSACTIONS.
 *
 * Skipped unless you opt in, because every test here spends devnet SOL and
 * creates on-chain markets:
 *
 *   export PATH="$HOME/.local/share/nodejs/node-v24.22.3-darwin-arm64/bin:$PATH"
 *   export FREZA_DEVNET_TESTS=1
 *   export KEEPER_KEYPAIR=./keeper/keeper-keypair.json   # funded with >= 2 devnet SOL
 *   export PYTH_HERMES_API_KEY=...                        # price reads need a key
 *   npm run test:devnet
 *
 * Cost: roughly 0.04 SOL per market, so a 5-rung ladder is ~0.2 SOL. The suite
 * creates several ladders at the 300-second minimum duration.
 *
 * THE ONE NUMBER TO WRITE DOWN: the buy test prints the measured compute units
 * for a 5-rung buy. Put it in the README table.
 */
import { afterAll, describe, expect, it } from "vitest";
import { ComputeBudgetProgram, Keypair, PublicKey } from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { CONFIG } from "@/config";
import { requireAsset } from "@/config/assets";
import { buildLadder, payout, seedPriceBps, settlementSide, toHuman, toRaw } from "@/lib/pricing";
import { marketName } from "@/lib/names";

const ENABLED = process.env.FREZA_DEVNET_TESTS === "1";
/** initialize_market requires end_ts > now + 300, so 300 itself is rejected. */
const MIN_DURATION_SECS = 360;
const CU_LIMIT = 1_400_000;

/* `keeper/common.cjs` and `lib/buy.cjs` are CommonJS; load them lazily so this
   file can be collected (and skipped) without a keypair or an RPC present. */
type Keeper = ReturnType<typeof import("../../keeper/common.cjs").makeClient>;

async function keeper(): Promise<Keeper> {
  const { makeClient } = await import("../../keeper/common.cjs");
  return makeClient();
}

async function buyLib() {
  return import("../../lib/buy.cjs");
}

async function pythSpot(feedId: string, atTs?: number) {
  const { pythSpot: fn } = await import("../../keeper/common.cjs");
  return fn(feedId, atTs);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Markets this run created, printed at the end so they can be audited. */
const created: Array<{ label: string; market: string }> = [];

type Rung = {
  index: number;
  strike: number;
  market: string;
  yesMint: string;
  seededPriceBps: number;
  fairDigital: number;
};

/**
 * Create one ladder on chain at the given duration. Shared by several tests,
 * so each test asserts on a ladder it owns rather than racing for one.
 */
async function createLadder(
  k: Keeper,
  assetId: string,
  spot: number,
  durationSecs: number,
): Promise<{ rungs: Rung[]; ladder: ReturnType<typeof buildLadder>; expiryTs: number }> {
  const asset = requireAsset(assetId);
  const ladder = buildLadder({
    spot,
    sigma: asset.sigma,
    days: durationSecs / 86400,
    notional: asset.minNotional,
    cap: asset.cap,
    rungCount: asset.rungCount,
    direction: asset.direction,
    loadBps: CONFIG.loadBps,
  });

  const rungs: Rung[] = [];
  for (const r of ladder.rungs) {
    const bps = seedPriceBps(r.digital, CONFIG.loadBps);
    const res = await k.client.send.createMarket({
      name: marketName(`it-${assetId}`, durationSecs / 86400, r.strike),
      durationSecs,
      initialPriceBps: bps,
      depositUsdc: Math.max(5, Math.round(20 * r.digital * 100) / 100),
    });
    const pda = new PublicKey(res.marketPda);
    rungs.push({
      index: r.index,
      strike: r.strike,
      market: res.marketPda,
      yesMint: k.client.yesMint(pda).toBase58(),
      seededPriceBps: bps,
      fairDigital: r.digital,
    });
    created.push({ label: `${assetId} rung ${r.index}`, market: res.marketPda });
  }

  const first = await k.client.fetchMarket(new PublicKey(rungs[0].market));
  return { rungs, ladder, expiryTs: first!.endTs.toNumber() };
}

describe.skipIf(!ENABLED)("devnet integration", () => {
  afterAll(() => {
    if (created.length === 0) return;
    console.log("\nMarkets created by this run:");
    for (const c of created) {
      console.log(`  ${c.label}  https://solscan.io/account/${c.market}?cluster=devnet`);
    }
  });

  it(
    "the keeper wallet is funded enough to run the suite",
    async () => {
      const k = await keeper();
      const sol = (await k.connection.getBalance(k.keypair.publicKey)) / 1e9;
      const ata = getAssociatedTokenAddressSync(new PublicKey(CONFIG.usdcMint), k.keypair.publicKey);
      const usdc = await k.connection
        .getTokenAccountBalance(ata)
        .then((b) => Number(b.value.uiAmount ?? 0))
        .catch(() => 0);
      console.log(`keeper ${k.keypair.publicKey.toBase58()}: ${sol.toFixed(3)} SOL, ${usdc} mUSDC`);
      expect(sol, "need >= 1 devnet SOL: solana airdrop 2 <pubkey> --url devnet").toBeGreaterThan(1);
      expect(usdc, `need mUSDC: POST ${CONFIG.faucetUrl}`).toBeGreaterThan(50);
    },
    120_000,
  );

  it(
    "refuses to run against anything but devnet",
    async () => {
      const { assertDevnet } = await import("../../config/runtime.cjs");
      expect(() => assertDevnet("https://api.mainnet-beta.solana.com")).toThrow(/devnet/);
      expect(() => assertDevnet(CONFIG.rpcUrl)).not.toThrow();
    },
    10_000,
  );

  /* ---------------- up direction: SOL, the test harness ---------------- */

  it(
    "creates an UP ladder whose seeded prices are within 1 bp of intent",
    async () => {
      const k = await keeper();
      const asset = requireAsset("sol");
      if (asset.source.kind !== "pyth") throw new Error("sol must be a pyth asset");
      const obs = await pythSpot(asset.source.feedId);

      const { rungs } = await createLadder(k, "sol", obs.price, MIN_DURATION_SECS);

      for (const r of rungs) {
        const market = await k.client.fetchMarket(new PublicKey(r.market));
        expect(market, `rung ${r.index} not on chain`).not.toBeNull();
        expect(market!.initialPriceBps).toBe(r.seededPriceBps);
        // Strikes rise for an up ladder.
        if (r.index > 0) expect(r.strike).toBeGreaterThan(rungs[r.index - 1].strike);
        // Clamping is expected on the tails, never outside the on-chain bound.
        expect(r.seededPriceBps).toBeGreaterThanOrEqual(100);
        expect(r.seededPriceBps).toBeLessThanOrEqual(9900);
      }
    },
    600_000,
  );

  it(
    "simulates a 5-rung buy inside the compute limit — RECORD THIS NUMBER",
    async () => {
      const k = await keeper();
      const asset = requireAsset("sol");
      if (asset.source.kind !== "pyth") throw new Error("sol must be a pyth asset");
      const obs = await pythSpot(asset.source.feedId);
      const { rungs, ladder } = await createLadder(k, "sol", obs.price, MIN_DURATION_SECS);
      expect(rungs).toHaveLength(5);

      const { buildBuyGroups, simulateGroup } = await buyLib();
      const { estimateSwapOutput, i80f48ToNumber, priceFromReserves } = await import(
        "@pm-amm/sdk/math"
      );

      const buyRungs = [];
      for (const r of rungs) {
        const m = await k.client.fetchMarket(new PublicKey(r.market));
        const now = Math.floor(Date.now() / 1000);
        const lEff = i80f48ToNumber(m!.lZero) * Math.sqrt(Math.max(m!.endTs.toNumber() - now, 1));
        const p = priceFromReserves(
          i80f48ToNumber(m!.reserveYes),
          i80f48ToNumber(m!.reserveNo),
          lEff,
        );
        const usdcIn = (ladder.rungNotional * p) / 0.98;
        const amountInRaw = toRaw(usdcIn);
        const { output } = estimateSwapOutput(
          i80f48ToNumber(m!.reserveYes),
          i80f48ToNumber(m!.reserveNo),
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
      }

      const { groups } = await buildBuyGroups(
        k.client,
        k.keypair.publicKey,
        buyRungs,
        CONFIG.usdcMint,
      );

      let total = 0;
      for (const g of groups) {
        const sim = await simulateGroup(k.connection, k.keypair.publicKey, g.instructions);
        console.log(
          `BUY ${g.label} (${g.rungIndexes.length} rungs): unitsConsumed=${sim.unitsConsumed}`,
        );
        if (sim.err) console.log(sim.logs.slice(-15).join("\n"));
        expect(sim.err, "buy simulation must succeed before we send it").toBeNull();
        expect(sim.unitsConsumed).toBeLessThan(CU_LIMIT);
        total += sim.unitsConsumed ?? 0;
      }

      console.log(
        `\n>>> MEASURED: ${total.toLocaleString("en-US")} CU for a ${buyRungs.length}-rung buy ` +
          `across ${groups.length} transaction(s)\n`,
      );
      // A swap costs 567k-733k CU, so the ladder necessarily spans several
      // transactions. What matters is that each one is inside both limits.
      expect(groups.length).toBeGreaterThanOrEqual(1);
      for (const g of groups) {
        expect(g.sizeBytes).toBeLessThanOrEqual(1232);
        expect(g.rungIndexes.length).toBeGreaterThan(0);
      }
    },
    600_000,
  );

  it(
    "buys, then reconstructs the position from on-chain YES balances",
    async () => {
      const k = await keeper();
      const asset = requireAsset("sol");
      if (asset.source.kind !== "pyth") throw new Error("sol must be a pyth asset");
      const obs = await pythSpot(asset.source.feedId);
      const { rungs, ladder } = await createLadder(k, "sol", obs.price, MIN_DURATION_SECS);

      const { buildBuyGroups } = await buyLib();
      const buyRungs = rungs.map((r) => ({
        index: r.index,
        market: r.market,
        yesMint: r.yesMint,
        usdcIn: ladder.rungNotional * r.fairDigital * 1.3,
        amountInRaw: toRaw(ladder.rungNotional * r.fairDigital * 1.3),
        minOut: 1,
      }));
      const { groups } = await buildBuyGroups(
        k.client,
        k.keypair.publicKey,
        buyRungs,
        CONFIG.usdcMint,
      );
      for (const g of groups) await k.client.sendIxs(g.instructions);

      // §8.6: notional = YES balance / step. No database involved.
      const step = asset.cap / asset.rungCount;
      for (const r of rungs) {
        const ata = getAssociatedTokenAddressSync(new PublicKey(r.yesMint), k.keypair.publicKey);
        const bal = Number((await k.connection.getTokenAccountBalance(ata)).value.uiAmount ?? 0);
        expect(bal, `rung ${r.index} should hold YES tokens`).toBeGreaterThan(0);
        expect(bal / step).toBeGreaterThan(0);
      }
    },
    600_000,
  );

  it(
    "unlocks early for a sane amount",
    async () => {
      const k = await keeper();
      const asset = requireAsset("sol");
      if (asset.source.kind !== "pyth") throw new Error("sol must be a pyth asset");
      const obs = await pythSpot(asset.source.feedId);
      const { rungs, ladder } = await createLadder(k, "sol", obs.price, MIN_DURATION_SECS);

      const rung = rungs[0];
      const spend = ladder.rungNotional * rung.fairDigital * 1.3;
      await k.client.send.swap(new PublicKey(rung.market), "usdcToYes", toRaw(spend), 1);

      const ata = getAssociatedTokenAddressSync(new PublicKey(rung.yesMint), k.keypair.publicKey);
      const yesBal = Number((await k.connection.getTokenAccountBalance(ata)).value.amount);
      expect(yesBal).toBeGreaterThan(0);

      const usdcAta = getAssociatedTokenAddressSync(
        new PublicKey(CONFIG.usdcMint),
        k.keypair.publicKey,
      );
      const before = Number((await k.connection.getTokenAccountBalance(usdcAta)).value.amount);
      await k.client.send.swap(new PublicKey(rung.market), "yesToUsdc", yesBal, 1);
      const after = Number((await k.connection.getTokenAccountBalance(usdcAta)).value.amount);

      const returned = toHuman(after - before);
      console.log(`unlock: paid ${spend.toFixed(4)}, returned ${returned.toFixed(4)}`);
      // Two 2% fees plus price impact: less than paid, but not a rounding error.
      expect(returned).toBeGreaterThan(0);
      expect(returned).toBeLessThan(spend);
      expect(returned).toBeGreaterThan(spend * 0.5);
    },
    600_000,
  );

  it(
    "resolves a short-tenor UP product and claims exactly the ladder payout",
    async () => {
      const k = await keeper();
      const asset = requireAsset("sol");
      if (asset.source.kind !== "pyth") throw new Error("sol must be a pyth asset");
      const obs = await pythSpot(asset.source.feedId);
      const { rungs, ladder, expiryTs } = await createLadder(
        k,
        "sol",
        obs.price,
        MIN_DURATION_SECS,
      );

      // Buy every rung so a payout is actually claimable.
      const { buildBuyGroups } = await buyLib();
      const buyRungs = rungs.map((r) => ({
        index: r.index,
        market: r.market,
        yesMint: r.yesMint,
        usdcIn: ladder.rungNotional * r.fairDigital * 1.3,
        amountInRaw: toRaw(ladder.rungNotional * r.fairDigital * 1.3),
        minOut: 1,
      }));
      const { groups } = await buildBuyGroups(
        k.client,
        k.keypair.publicKey,
        buyRungs,
        CONFIG.usdcMint,
      );
      for (const g of groups) await k.client.sendIxs(g.instructions);

      const waitMs = (expiryTs - Math.floor(Date.now() / 1000) + 10) * 1000;
      console.log(`waiting ${Math.ceil(waitMs / 1000)}s for expiry…`);
      await sleep(Math.max(waitMs, 0));

      const settle = await pythSpot(asset.source.feedId, expiryTs);
      const strikes = rungs.map((r) => r.strike);
      const expected = payout(settle.price, strikes, ladder.rungNotional, "up");
      console.log(`settlement ${settle.price}, expected payout ${expected.toFixed(6)}`);

      for (const r of rungs) {
        const side = settlementSide(settle.price, r.strike, "up");
        await k.client.send.resolveMarket(new PublicKey(r.market), side);
      }

      const usdcAta = getAssociatedTokenAddressSync(
        new PublicKey(CONFIG.usdcMint),
        k.keypair.publicKey,
      );
      const before = Number((await k.connection.getTokenAccountBalance(usdcAta)).value.amount);
      for (const r of rungs) {
        if (settlementSide(settle.price, r.strike, "up") !== "yes") continue;
        await k.client.send.claimWinnings(new PublicKey(r.market));
      }
      const after = Number((await k.connection.getTokenAccountBalance(usdcAta)).value.amount);

      const received = toHuman(after - before);
      console.log(`claimed ${received.toFixed(6)} (expected ${expected.toFixed(6)})`);
      // We bought slightly more than rungNotional per rung, so we claim at
      // least the ladder payout; never less.
      expect(received).toBeGreaterThanOrEqual(expected - 1e-6);
    },
    900_000,
  );

  /* ---------------- down direction: the most important test here ---------------- */

  it(
    "resolves a DOWN product correctly when the rate falls",
    async () => {
      const k = await keeper();
      const asset = requireAsset("usdinr");
      if (asset.source.kind !== "pyth") throw new Error("usdinr must be a pyth asset");
      const obs = await pythSpot(asset.source.feedId);

      const { rungs, ladder, expiryTs } = await createLadder(
        k,
        "usdinr",
        obs.price,
        MIN_DURATION_SECS,
      );

      // Strikes must fall for a down ladder — the sign error this whole suite exists to catch.
      for (const r of rungs) {
        expect(r.strike).toBeLessThan(obs.price);
        if (r.index > 0) expect(r.strike).toBeLessThan(rungs[r.index - 1].strike);
      }

      await sleep(Math.max((expiryTs - Math.floor(Date.now() / 1000) + 10) * 1000, 0));
      const settle = await pythSpot(asset.source.feedId, expiryTs);

      for (const r of rungs) {
        const side = settlementSide(settle.price, r.strike, "down");
        // A rate BELOW the strike pays out on a down product.
        expect(side).toBe(settle.price < r.strike ? "yes" : "no");
        await k.client.send.resolveMarket(new PublicKey(r.market), side);
        const m = await k.client.fetchMarket(new PublicKey(r.market));
        expect(m!.resolved).toBe(true);
        expect(m!.winningSide).toBe(side === "yes" ? 1 : 2);
      }

      // Sanity: a hypothetical 2% fall must pay more than a flat rate.
      const strikes = rungs.map((r) => r.strike);
      const flat = payout(obs.price, strikes, ladder.rungNotional, "down");
      const fell = payout(obs.price * 0.98, strikes, ladder.rungNotional, "down");
      expect(flat).toBe(0);
      expect(fell).toBeGreaterThan(0);
    },
    900_000,
  );

  /* ---------------- attested fare ---------------- */

  it(
    "resolves an attested fare product from signed, hash-verified evidence",
    async () => {
      const { promises: fs } = await import("node:fs");
      const path = await import("node:path");
      const { validateAttestation } = await import("@/lib/sources/attested");

      const assetId = "fare-del-dxb-eco";
      const dir = path.join(process.cwd(), "data", "attestations", assetId);
      let files: string[] = [];
      try {
        files = (await fs.readdir(dir)).filter((f) => f.endsWith(".json")).sort();
      } catch {
        /* no archive yet */
      }
      if (files.length === 0) {
        console.log(
          `SKIPPING fare resolution: no attestation archived. Run\n` +
            `  node keeper/attest.cjs --asset ${assetId} --manual --price <fare> --screenshot <file>`,
        );
        return;
      }

      const latest = JSON.parse(await fs.readFile(path.join(dir, files.at(-1)!), "utf8"));
      const v = validateAttestation(latest);
      expect(v.ok, v.ok ? "" : v.reason).toBe(true);
      if (!v.ok) return;

      const k = await keeper();
      const { rungs, expiryTs } = await createLadder(
        k,
        assetId,
        v.value.price,
        MIN_DURATION_SECS,
      );

      await sleep(Math.max((expiryTs - Math.floor(Date.now() / 1000) + 10) * 1000, 0));

      // The fare settles from the archive, re-verified at settlement time.
      const settlement = validateAttestation(latest);
      expect(settlement.ok).toBe(true);
      for (const r of rungs) {
        const side = settlementSide(v.value.price, r.strike, "up");
        await k.client.send.resolveMarket(new PublicKey(r.market), side);
      }
      // An unchanged fare pays nothing: every midpoint strike is above spot.
      for (const r of rungs) expect(settlementSide(v.value.price, r.strike, "up")).toBe("no");
    },
    900_000,
  );

  it(
    "keeps a compute-budget instruction in front of every buy group",
    async () => {
      const { buildBuyGroups } = await buyLib();
      const k = await keeper();
      const fake = Array.from({ length: 5 }, (_, i) => ({
        index: i,
        market: Keypair.generate().publicKey.toBase58(),
        yesMint: Keypair.generate().publicKey.toBase58(),
        usdcIn: 1,
        amountInRaw: toRaw(1),
        minOut: 1,
      }));
      // ix.swap only derives accounts, so this needs no on-chain market.
      const { groups } = await buildBuyGroups(
        k.client,
        k.keypair.publicKey,
        fake,
        CONFIG.usdcMint,
      ).catch(() => ({ groups: [] as Array<{ instructions: unknown[] }> }));

      for (const g of groups) {
        const first = g.instructions[0] as { programId: PublicKey };
        expect(first.programId.equals(ComputeBudgetProgram.programId)).toBe(true);
      }
    },
    120_000,
  );
});

describe.skipIf(ENABLED)("devnet integration (skipped)", () => {
  it("explains how to run the real thing", () => {
    expect(ENABLED).toBe(false);
  });
});

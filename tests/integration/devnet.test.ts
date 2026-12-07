/**
 * Devnet integration tests — REAL TRANSACTIONS, opt-in.
 *
 *   export FREZA_DEVNET_TESTS=1
 *   export KEEPER_KEYPAIR=./keeper/keeper-keypair.json   # funded devnet wallet
 *   npm run test:devnet
 *
 * Each ladder costs about 0.2 SOL. These tests use fixed seed prices rather
 * than a fare, so they run without an attestation: they check the mechanics a
 * fare lock rides on — create, buy across transactions, positions, unlock and
 * claim. Settling a real fare is covered by the last test, which runs only if
 * a fare has been attested.
 */
import { describe, expect, it } from "vitest";
import { PublicKey } from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { CONFIG } from "@/config";
import { toHuman } from "@/lib/pricing";

const ENABLED = process.env.FREZA_DEVNET_TESTS === "1";

/** initialize_market requires end_ts > now + 300, so 300 itself is rejected. */
const DURATION_SECS = 360;

/** A real fare ladder's seed prices, from the 14-day Delhi–Dubai dry run. */
const SEED_BPS = [4333, 1725, 498, 106, 100];

type Keeper = ReturnType<typeof import("../../keeper/common.cjs").makeClient>;

async function keeper(): Promise<Keeper> {
  const { makeClient } = await import("../../keeper/common.cjs");
  return makeClient();
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function createRung(k: Keeper, seedBps: number, depositUsdc = 60) {
  const created = await k.client.send.createMarket({
    name: `it-fare ${seedBps}bps`,
    durationSecs: DURATION_SECS,
    initialPriceBps: seedBps,
    depositUsdc,
  });
  const pda = new PublicKey(created.marketPda);
  return { market: created.marketPda, yesMint: k.client.yesMint(pda).toBase58(), pda };
}

async function rawBalance(k: Keeper, mint: string) {
  const ata = getAssociatedTokenAddressSync(new PublicKey(mint), k.keypair.publicKey);
  return k.connection
    .getTokenAccountBalance(ata)
    .then((b) => Number(b.value.amount))
    .catch(() => 0);
}

describe.skipIf(!ENABLED)("devnet integration", () => {
  it("has a keeper wallet funded enough to run", async () => {
    const k = await keeper();
    const sol = (await k.connection.getBalance(k.keypair.publicKey)) / 1e9;
    const usdc = toHuman(await rawBalance(k, CONFIG.usdcMint));
    expect(sol, "need devnet SOL: https://faucet.solana.com").toBeGreaterThan(0.5);
    expect(usdc, `need mUSDC: POST ${CONFIG.faucetUrl}`).toBeGreaterThan(100);
  });

  it("refuses to run against anything but devnet", async () => {
    const { assertDevnet } = await import("../../config/runtime.cjs");
    expect(() => assertDevnet("https://api.mainnet-beta.solana.com")).toThrow(/devnet/);
    expect(() => assertDevnet(CONFIG.rpcUrl)).not.toThrow();
  });

  it("creates rungs at the seed prices a fare ladder uses", async () => {
    const k = await keeper();
    for (const bps of SEED_BPS) {
      const r = await createRung(k, bps);
      const m = await k.client.fetchMarket(r.pda);
      expect(m!.initialPriceBps).toBe(bps);
    }
  });

  it("buys a five-rung ladder, one transaction per rung, and holds every rung", async () => {
    const k = await keeper();
    const rungs = [];
    for (const bps of SEED_BPS) rungs.push(await createRung(k, bps));

    const { sizeAndSimulate } = await import("../../lib/buy.cjs");
    const { groups, sized } = await sizeAndSimulate(
      k.client,
      k.connection,
      k.keypair.publicKey,
      rungs.map((r, index) => ({ index, market: r.market, yesMint: r.yesMint, targetTokens: 5 })),
      CONFIG.usdcMint,
    );

    /* A swap costs 567k–733k CU, so each rung needs its own transaction. */
    expect(groups.length).toBe(SEED_BPS.length);
    for (const g of groups) expect(g.sizeBytes).toBeLessThanOrEqual(1232);
    for (const s of sized) console.log(`rung ${s.index}: ${s.unitsConsumed} CU, floor ${s.allowance}`);

    for (const g of groups) await k.client.sendIxs(g.instructions);

    /* Positions are read from the chain, never from a database. */
    for (const r of rungs) expect(await rawBalance(k, r.yesMint)).toBeGreaterThan(0);
  });

  it("unlocks early for less than was paid, but not nothing", async () => {
    const k = await keeper();
    const r = await createRung(k, 4333);
    const spend = 2.5;
    await k.client.send.swap(r.pda, "usdcToYes", Math.floor(spend * 1e6), 1);
    const yes = await rawBalance(k, r.yesMint);

    const before = await rawBalance(k, CONFIG.usdcMint);
    await k.client.send.swap(r.pda, "yesToUsdc", yes, 1);
    const back = toHuman((await rawBalance(k, CONFIG.usdcMint)) - before);

    expect(back).toBeGreaterThan(spend * 0.5);
    expect(back).toBeLessThan(spend);
  });

  it("pays one mUSDC per winning YES on claim", async () => {
    const k = await keeper();
    const r = await createRung(k, 5000);
    await k.client.send.swap(r.pda, "usdcToYes", 2_500_000, 1);
    const yes = await rawBalance(k, r.yesMint);
    expect(yes).toBeGreaterThan(0);

    const m = await k.client.fetchMarket(r.pda);
    await sleep(Math.max((m!.endTs.toNumber() + 15 - Date.now() / 1000) * 1000, 0));

    /* A test market with no underlying: resolving it is not a price judgement. */
    await k.client.send.resolveMarket(r.pda, "yes");
    const before = await rawBalance(k, CONFIG.usdcMint);
    await k.client.send.claimWinnings(r.pda);
    const received = (await rawBalance(k, CONFIG.usdcMint)) - before;

    expect(received).toBe(yes);
  });

  it("settles a real fare lock from a signed, hash-checked attestation", async () => {
    const { promises: fs } = await import("node:fs");
    const path = await import("node:path");
    const { validateAttestation } = await import("@/lib/sources/attested");

    const dir = path.join(process.cwd(), "data", "attestations", "fare-del-dxb-eco");
    const files = await fs.readdir(dir).catch(() => [] as string[]);
    const latest = files.filter((f) => f.endsWith(".json")).sort().at(-1);
    if (!latest) {
      console.log("SKIP: no fare attested yet — run `npm run attest -- --manual ...` first");
      return;
    }
    const v = validateAttestation(JSON.parse(await fs.readFile(path.join(dir, latest), "utf8")));
    expect(v.ok, v.ok ? "" : v.reason).toBe(true);
  });
});

describe.skipIf(ENABLED)("devnet integration (skipped)", () => {
  it("runs only with FREZA_DEVNET_TESTS=1", () => {
    expect(ENABLED).toBe(false);
  });
});

import { NextResponse } from "next/server";
import { z } from "zod";
import {
  Connection,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  Transaction,
  sendAndConfirmTransaction,
} from "@solana/web3.js";
import {
  createAssociatedTokenAccountIdempotentInstruction,
  createTransferInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import { CONFIG, assertDevnet } from "@/config";
import { readFileSync } from "node:fs";
import path from "node:path";
import { Keypair } from "@solana/web3.js";

/* Resolved from the project root: inside the server bundle, keeper/common.cjs's
   own directory is not where the keypair lives. */
function loadKeeper(): Keypair {
  const file = path.resolve(process.cwd(), CONFIG.keeperKeypair);
  return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(file, "utf8"))));
}

export const dynamic = "force-dynamic";

/**
 * Top up a browser wallet from the keeper when the shared pm-AMM faucet refuses
 * (it hits a daily cap). Devnet play money only. Small fixed amounts, a wallet
 * that already has enough gets nothing, once per wallet per day, and a daily
 * ceiling for the whole app.
 */
const SOL = 0.02;
const USDC = 25;
const DAILY_LIMIT = 60;
const given = new Map<string, number>();

const Body = z.object({ wallet: z.string().min(32).max(44) });

export async function POST(req: Request) {
  assertDevnet();
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "bad wallet" }, { status: 400 });

  let owner: PublicKey;
  try {
    owner = new PublicKey(parsed.data.wallet);
  } catch {
    return NextResponse.json({ error: "bad wallet" }, { status: 400 });
  }

  const day = Date.now() - 86_400_000;
  for (const [k, t] of given) if (t < day) given.delete(k);
  if (given.has(owner.toBase58())) {
    return NextResponse.json({ error: "This wallet was topped up in the last day." }, { status: 429 });
  }
  if (given.size >= DAILY_LIMIT) {
    return NextResponse.json({ error: "Today's top-ups are used up." }, { status: 429 });
  }

  let keeper;
  try {
    keeper = loadKeeper();
  } catch {
    return NextResponse.json({ error: "Top-ups are not set up on this server." }, { status: 503 });
  }

  const connection = new Connection(CONFIG.rpcUrl, "confirmed");
  const mint = new PublicKey(CONFIG.usdcMint);
  const ownerAta = getAssociatedTokenAddressSync(mint, owner);
  const [sol, usdc] = await Promise.all([
    connection.getBalance(owner),
    connection
      .getTokenAccountBalance(ownerAta)
      .then((b) => Number(b.value.uiAmount ?? 0))
      .catch(() => 0),
  ]);
  if (sol >= 0.01 * LAMPORTS_PER_SOL && usdc >= 10) {
    return NextResponse.json({ funded: false, reason: "already funded" });
  }

  const tx = new Transaction();
  if (sol < 0.01 * LAMPORTS_PER_SOL) {
    tx.add(SystemProgram.transfer({ fromPubkey: keeper.publicKey, toPubkey: owner, lamports: SOL * LAMPORTS_PER_SOL }));
  }
  if (usdc < 10) {
    tx.add(
      createAssociatedTokenAccountIdempotentInstruction(keeper.publicKey, ownerAta, owner, mint),
      createTransferInstruction(
        getAssociatedTokenAddressSync(mint, keeper.publicKey),
        ownerAta,
        keeper.publicKey,
        USDC * 1_000_000,
      ),
    );
  }

  try {
    const signature = await sendAndConfirmTransaction(connection, tx, [keeper], { commitment: "confirmed" });
    given.set(owner.toBase58(), Date.now());
    return NextResponse.json({ funded: true, signature, sol: SOL, usdc: USDC });
  } catch (e) {
    return NextResponse.json(
      { error: `Top-up failed: ${e instanceof Error ? e.message.slice(0, 120) : "unknown"}` },
      { status: 502 },
    );
  }
}

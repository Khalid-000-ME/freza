import { NextResponse } from "next/server";
import { z } from "zod";
import { readFileSync } from "node:fs";
import path from "node:path";
import { Connection, Keypair, PublicKey, Transaction } from "@solana/web3.js";
import {
  createAssociatedTokenAccountIdempotentInstruction,
  createTransferInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import { CONFIG, assertDevnet } from "@/config";
import { getProduct } from "@/lib/products";
import { settlementSide } from "@/lib/pricing";
import { cashoutFor, fareAtBooking } from "@/lib/demoFare";

export const dynamic = "force-dynamic";

/*
 * Booking cashes the freeze out. The desk takes the customer's cover tokens and
 * pays, in the same transaction, what they are worth at today's fare less its
 * margin. The desk then holds the cover to settlement and carries the risk.
 */

/** The desk keeps at least this much after any payout. */
const RESERVE_FLOOR = 50;
/** The most the desk pays out in a day, across all bookings. */
const DAILY_CAP = 150;
const paid: Array<{ at: number; amount: number }> = [];

const Body = z.object({ wallet: z.string().min(32).max(44), productId: z.string().min(1) });

function loadKeeper(): Keypair {
  const file = path.resolve(process.cwd(), CONFIG.keeperKeypair);
  return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(file, "utf8"))));
}

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function POST(req: Request) {
  assertDevnet();
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return fail("bad request");
  let owner: PublicKey;
  try {
    owner = new PublicKey(parsed.data.wallet);
  } catch {
    return fail("bad wallet");
  }
  const product = await getProduct(parsed.data.productId);
  if (!product) return fail("unknown hold", 404);
  if (product.status !== "open" || Date.now() / 1000 >= product.expiryTs) return fail("This hold has closed; claim it from My holds.");

  let desk: Keypair;
  try {
    desk = loadKeeper();
  } catch {
    return fail("Booking is not set up on this server.", 503);
  }

  const connection = new Connection(CONFIG.rpcUrl, "confirmed");
  const fare = fareAtBooking(product.spotAtCreation);

  /* What the customer holds on each step, read from chain, never from the client. */
  const held = await Promise.all(
    product.rungs.map(async (r) => {
      const mint = new PublicKey(r.yesMint);
      const ata = getAssociatedTokenAddressSync(mint, owner);
      const bal = await connection.getTokenAccountBalance(ata).catch(() => null);
      return { r, mint, ata, raw: BigInt(bal?.value.amount ?? "0"), ui: Number(bal?.value.uiAmount ?? 0) };
    }),
  );
  const mine = held.filter((h) => h.raw > 0n);
  if (mine.length === 0) return fail("No freeze to cash out on this hold.");

  const value = mine.reduce((s, h) => (settlementSide(fare, h.r.strike, product.direction) === "yes" ? s + h.ui : s), 0);
  const payout = cashoutFor(value);

  const day = Date.now() - 86_400_000;
  while (paid.length && paid[0].at < day) paid.shift();
  const today = paid.reduce((s, p) => s + p.amount, 0);
  if (today + payout > DAILY_CAP) return fail("The desk has paid out its limit for today. Try again tomorrow.", 429);

  const usdc = new PublicKey(CONFIG.usdcMint);
  const deskUsdc = getAssociatedTokenAddressSync(usdc, desk.publicKey);
  const reserve = Number((await connection.getTokenAccountBalance(deskUsdc)).value.uiAmount ?? 0);
  if (reserve - payout < RESERVE_FLOOR) return fail("The desk's reserve is too low to pay this out right now.", 503);

  const tx = new Transaction();
  for (const h of mine) {
    const to = getAssociatedTokenAddressSync(h.mint, desk.publicKey);
    tx.add(createAssociatedTokenAccountIdempotentInstruction(owner, to, desk.publicKey, h.mint));
    tx.add(createTransferInstruction(h.ata, to, owner, h.raw));
  }
  if (payout > 0) {
    const userUsdc = getAssociatedTokenAddressSync(usdc, owner);
    tx.add(createAssociatedTokenAccountIdempotentInstruction(owner, userUsdc, owner, usdc));
    tx.add(createTransferInstruction(deskUsdc, userUsdc, desk.publicKey, BigInt(Math.round(payout * 1e6))));
  }
  tx.feePayer = owner;
  tx.recentBlockhash = (await connection.getLatestBlockhash("confirmed")).blockhash;
  tx.partialSign(desk);
  paid.push({ at: Date.now(), amount: payout });

  return NextResponse.json({
    tx: tx.serialize({ requireAllSignatures: false }).toString("base64"),
    fare,
    value,
    payout,
    margin: Math.round((value - payout) * 100) / 100,
  });
}

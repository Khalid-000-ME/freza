import { NextResponse } from "next/server";
import { z } from "zod";
import { readFileSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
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
import { cashoutFor } from "@/lib/desk";
import { BookingFareError, bookingFare } from "@/lib/bookingFare";

export const dynamic = "force-dynamic";

/*
 * Booking cashes the freeze out. The desk takes the customer's cover tokens and
 * pays, in the same transaction, what they are worth at today's fare less its
 * margin. The desk then holds the cover to settlement and carries the risk.
 */

/** The desk keeps at least this much after any payout. */
const RESERVE_FLOOR = 50;
/** The most the desk pays out in a day: a share of its reserve, so it grows as the desk does. */
const DAILY_SHARE = Number(process.env.DESK_DAILY_SHARE ?? 0.4);
/**
 * The most cover the desk may carry on one flight, as a share of its reserve.
 * Cover on one flight settles on one fare reading, so it all wins or all loses.
 */
const FLIGHT_SHARE = Number(process.env.DESK_FLIGHT_SHARE ?? 0.25);
/*
 * Payouts offered in the last day, kept on disk so a restart can't reset the
 * daily limit. Counted when offered, not when sent: an unsent offer still uses
 * up limit for a day, which errs on the side of the reserve.
 */
const LEDGER = path.join(process.cwd(), "data", "desk-payouts.json");
type Payout = { at: number; amount: number; wallet: string; productId: string };

async function recentPayouts(): Promise<Payout[]> {
  const since = Date.now() - 86_400_000;
  const all = await readFile(LEDGER, "utf8")
    .then((t) => JSON.parse(t) as Payout[])
    .catch(() => []);
  return all.filter((p) => p.at >= since);
}

async function recordPayout(p: Payout) {
  await writeFile(LEDGER, JSON.stringify([...(await recentPayouts()), p]));
}

const Body = z.object({ wallet: z.string().min(32).max(44), productId: z.string().min(1) });

function loadKeeper(): Keypair {
  const file = path.resolve(process.cwd(), CONFIG.keeperKeypair);
  return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(file, "utf8"))));
}

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** Today's flights and fare for a hold's route: what the booking screen lists. */
export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("productId");
  const product = id ? await getProduct(id) : undefined;
  if (!product) return fail("unknown hold", 404);
  try {
    const today = await bookingFare(product);
    return NextResponse.json({ fare: today.fare, offers: today.offers.slice(0, 8), fetchedAt: today.fetchedAt });
  } catch (e) {
    return fail(e instanceof Error ? e.message : String(e), e instanceof BookingFareError ? 503 : 500);
  }
}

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
  let fare: number;
  try {
    fare = (await bookingFare(product)).fare;
  } catch (e) {
    return fail(e instanceof Error ? e.message : String(e), 503);
  }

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

  const usdc = new PublicKey(CONFIG.usdcMint);
  const deskUsdc = getAssociatedTokenAddressSync(usdc, desk.publicKey);
  const reserve = Number((await connection.getTokenAccountBalance(deskUsdc)).value.uiAmount ?? 0);
  if (reserve - payout < RESERVE_FLOOR) return fail("The desk's reserve is too low to pay this out right now.", 503);

  const today = (await recentPayouts()).reduce((s, p) => s + p.amount, 0);
  if (today + payout > reserve * DAILY_SHARE) return fail("The desk has paid out its limit for today. Try again tomorrow.", 429);

  /* What the desk already carries on this flight, read from chain so it survives restarts:
     the cover it holds that pays at today's fare, which it loses if the fare falls back. */
  const carried = await Promise.all(
    product.rungs.map(async (r) => {
      if (settlementSide(fare, r.strike, product.direction) !== "yes") return 0;
      const ata = getAssociatedTokenAddressSync(new PublicKey(r.yesMint), desk.publicKey);
      const bal = await connection.getTokenAccountBalance(ata).catch(() => null);
      return Number(bal?.value.uiAmount ?? 0);
    }),
  );
  const exposure = carried.reduce((s, v) => s + v, 0);
  if (exposure + value > reserve * FLIGHT_SHARE) {
    return fail("The desk is carrying as much as it can on this flight. Try again after it settles.", 429);
  }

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
  await recordPayout({ at: Date.now(), amount: payout, wallet: owner.toBase58(), productId: product.id });

  return NextResponse.json({
    tx: tx.serialize({ requireAllSignatures: false }).toString("base64"),
    fare,
    value,
    payout,
    margin: Math.round((value - payout) * 100) / 100,
  });
}

import { NextResponse } from "next/server";
import { z } from "zod";
import bs58 from "bs58";
import { Connection, Transaction } from "@solana/web3.js";
import { CONFIG, assertDevnet } from "@/config";
import { openOffer, updateOffer } from "@/lib/deskLedger";
import { loadDesk } from "@/lib/deskKeypair";

export const dynamic = "force-dynamic";

/*
 * The second half of a booking. The customer has signed the desk's offer from
 * POST /api/book; the server checks it is that offer, unchanged, adds the desk's
 * signature and sends it. Sending here, not from the browser, is what lets the
 * daily limit count every payout that goes out and none that doesn't.
 */

const Body = z.object({ nonce: z.string().uuid(), tx: z.string().min(1) });
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function POST(req: Request) {
  assertDevnet();
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return fail("bad request");
  const offer = await openOffer(parsed.data.nonce);
  if (!offer?.message) return fail("This offer has expired. Book again for a fresh one.", 410);

  let tx: Transaction;
  try {
    tx = Transaction.from(Buffer.from(parsed.data.tx, "base64"));
  } catch {
    return fail("bad transaction");
  }
  if (tx.serializeMessage().toString("base64") !== offer.message) return fail("This isn't the transaction the desk offered.");
  const mine = tx.signatures.find((s) => s.publicKey.toBase58() === offer.wallet);
  if (!mine?.signature || !tx.verifySignatures(false)) return fail("The transaction isn't signed by your wallet.");

  const desk = loadDesk();
  tx.partialSign(desk);
  /* The fee payer's signature names the transaction. Noted before sending, so a send that
     lands after a crash is still found on chain and counted. */
  const sig = bs58.encode(tx.signatures[0].signature!);
  await updateOffer(offer.nonce!, { sig });

  const connection = new Connection(CONFIG.rpcUrl, "confirmed");
  try {
    await connection.sendRawTransaction(tx.serialize());
    const res = await connection.confirmTransaction(sig, "confirmed");
    if (res.value.err) return fail("The booking failed on chain; nothing was paid.", 502);
  } catch (e) {
    return fail(`The booking could not be sent: ${e instanceof Error ? e.message.slice(0, 120) : String(e)}`, 502);
  }
  await updateOffer(offer.nonce!, { status: "sent" });
  return NextResponse.json({ sig });
}

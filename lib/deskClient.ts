"use client";

/** What the desk paid for a hold's cover. */
export type DeskPayout = { sig: string; fare: number; worth: number; market: number; payout: number };

/**
 * Sell a hold's cover to the desk: get its offer, sign it, and hand it back for
 * the server to send (it adds the desk's signature). Used by booking and by
 * Collect payout on holds booked before booking paid out.
 */
export async function sellCoverToDesk(
  wallet: { publicKey: { toBase58(): string } | null; cosign: (tx: string) => Promise<string> },
  productId: string,
): Promise<DeskPayout> {
  if (!wallet.publicKey) throw new Error("No wallet yet.");
  const post = async (url: string, body: unknown) => {
    const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const json = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(json.error ?? "The desk could not be reached.");
    return json;
  };
  const offer = await post("/api/book", { wallet: wallet.publicKey.toBase58(), productId });
  const { sig } = await post("/api/book/send", { nonce: offer.nonce, tx: await wallet.cosign(offer.tx) });
  return { sig, fare: offer.fare, worth: offer.worth, market: offer.market, payout: offer.payout };
}

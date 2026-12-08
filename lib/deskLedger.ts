import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type { Connection } from "@solana/web3.js";

/*
 * The desk's payouts in the last day, kept on disk so a restart can't reset the
 * daily limit.
 *
 * A payout is offered first: the customer signs the transaction and hands it
 * back, and the server adds the desk's signature and sends it (app/api/book/send).
 * So the server knows every payout that goes out. An offer counts toward the
 * limit while its transaction could still be sent (about two minutes, the life
 * of a blockhash); after that it counts only if it landed, checked on chain.
 */

const LEDGER = path.join(process.cwd(), "data", "desk-payouts.json");
/** How long an unsent offer can still be sent, and so still counts. */
const OFFER_LIFE_MS = 120_000;

export type Payout = {
  at: number;
  amount: number;
  wallet: string;
  productId: string;
  nonce?: string;
  /** The offered transaction's message, base64: what the customer must sign unchanged. */
  message?: string;
  /** The transaction's signature, once the customer has signed it. */
  sig?: string;
  /** Entries written before offers existed have no status: they were paid. */
  status?: "offered" | "sent";
};

let queue: Promise<unknown> = Promise.resolve();
/** One ledger change at a time, so two bookings can't overwrite each other. */
function locked<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn);
  queue = run.catch(() => undefined);
  return run;
}

async function readAll(): Promise<Payout[]> {
  return readFile(LEDGER, "utf8")
    .then((t) => JSON.parse(t) as Payout[])
    .catch(() => []);
}

const save = (all: Payout[]) => writeFile(LEDGER, JSON.stringify(all));

/**
 * Payouts that count toward today's limit: sent ones, and offers that could
 * still be sent. Expired offers are checked on chain once, then kept or dropped.
 */
export function recentPayouts(connection: Connection): Promise<Payout[]> {
  return locked(async () => {
    const now = Date.now();
    const all = (await readAll()).filter((p) => p.at >= now - 86_400_000);
    /* A signed offer gets twice as long: by then its blockhash has expired, so it has landed or never will. */
    const stale = all.filter((p) => p.status === "offered" && now - p.at > (p.sig ? 2 : 1) * OFFER_LIFE_MS);
    const landed = new Set<string>();
    const sigs = stale.flatMap((p) => (p.sig ? [p.sig] : []));
    if (sigs.length) {
      const st = await connection.getSignatureStatuses(sigs, { searchTransactionHistory: true });
      st.value.forEach((s, i) => {
        if (s && !s.err && s.confirmationStatus !== "processed") landed.add(sigs[i]);
      });
    }
    const kept = all
      .filter((p) => !stale.includes(p) || (p.sig && landed.has(p.sig)))
      .map((p) => (p.sig && landed.has(p.sig) ? { ...p, status: "sent" as const } : p));
    await save(kept);
    return kept;
  });
}

/** Record an offer; it counts toward the limit from now on. Returns its nonce. */
export function recordOffer(p: Omit<Payout, "nonce" | "status" | "at">): Promise<string> {
  return locked(async () => {
    const nonce = randomUUID();
    await save([...(await readAll()), { ...p, at: Date.now(), nonce, status: "offered" }]);
    return nonce;
  });
}

/** Note an offer's signature (before sending) or that it was sent. */
export function updateOffer(nonce: string, patch: Partial<Pick<Payout, "sig" | "status">>): Promise<void> {
  return locked(async () => {
    await save((await readAll()).map((p) => (p.nonce === nonce ? { ...p, ...patch } : p)));
  });
}

/** An offer still waiting for the customer, if it has not expired. */
export async function openOffer(nonce: string): Promise<Payout | undefined> {
  const p = (await readAll()).find((x) => x.nonce === nonce);
  return p && p.status === "offered" && !p.sig && Date.now() - p.at <= OFFER_LIFE_MS ? p : undefined;
}

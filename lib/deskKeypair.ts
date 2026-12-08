import { readFileSync } from "node:fs";
import path from "node:path";
import { Keypair } from "@solana/web3.js";
import { CONFIG } from "@/config";

/** The desk's wallet: the keeper's keypair, on the server only. Throws if it isn't set up. */
export function loadDesk(): Keypair {
  const file = path.resolve(process.cwd(), CONFIG.keeperKeypair);
  return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(file, "utf8"))));
}

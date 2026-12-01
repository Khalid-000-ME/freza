/**
 * Explorer links, keyed by cluster rather than hardcoded, so a judge can verify
 * every hash and address we render. Never print a bare unlinked hash.
 */
export type Cluster = "devnet" | "testnet" | "mainnet-beta";

/**
 * Reads NEXT_PUBLIC_RPC_URL only, never the server config: this module is
 * imported by client components, where node: built-ins cannot be bundled.
 */
export function cluster(
  rpcUrl: string = process.env.NEXT_PUBLIC_RPC_URL ?? "https://api.devnet.solana.com",
): Cluster {
  const u = rpcUrl.toLowerCase();
  if (u.includes("devnet")) return "devnet";
  if (u.includes("testnet")) return "testnet";
  return "mainnet-beta";
}

const EXPLORERS: Record<Cluster, { tx: (s: string) => string; account: (a: string) => string }> = {
  devnet: {
    tx: (s) => `https://solscan.io/tx/${s}?cluster=devnet`,
    account: (a) => `https://solscan.io/account/${a}?cluster=devnet`,
  },
  testnet: {
    tx: (s) => `https://solscan.io/tx/${s}?cluster=testnet`,
    account: (a) => `https://solscan.io/account/${a}?cluster=testnet`,
  },
  "mainnet-beta": {
    tx: (s) => `https://solscan.io/tx/${s}`,
    account: (a) => `https://solscan.io/account/${a}`,
  },
};

export function txUrl(signature: string, c: Cluster = cluster()): string {
  return EXPLORERS[c].tx(signature);
}

export function accountUrl(address: string, c: Cluster = cluster()): string {
  return EXPLORERS[c].account(address);
}

export function truncate(value: string, head = 4, tail = 4): string {
  if (value.length <= head + tail + 1) return value;
  return `${value.slice(0, head)}…${value.slice(-tail)}`;
}

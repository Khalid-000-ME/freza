/**
 * Browser-safe config. Only NEXT_PUBLIC_* values and constants — no node:
 * built-ins, so this can be imported from a client component. The server
 * config (config/index.ts) stays out of the client bundle.
 */
export const PUBLIC_CONFIG = {
  rpcUrl: process.env.NEXT_PUBLIC_RPC_URL ?? "https://api.devnet.solana.com",
  pmAmmProgramId: "GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y",
  /** Devnet mock USDC, 6 decimals. */
  usdcMint: "3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ",
  faucetUrl: "https://pm-amm-devnet.vercel.app/api/faucet",
  cuLimit: 1_400_000,
} as const;

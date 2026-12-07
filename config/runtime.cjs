/**
 * Shared runtime config + the devnet guard.
 *
 * CJS so the keeper scripts and the app enforce the SAME guard. The pm-AMM
 * program id is identical on devnet and mainnet-beta, where the collateral is
 * real Circle USDC. Everything here hard-fails if the RPC is not devnet.
 */
require("./env.cjs").loadEnv();

const CONFIG = {
  rpcUrl: process.env.NEXT_PUBLIC_RPC_URL || process.env.RPC_URL || "https://api.devnet.solana.com",
  pmAmmProgramId: "GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y",
  /** Devnet mock USDC, 6 decimals. */
  usdcMint: "3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ",
  faucetUrl: "https://pm-amm-devnet.vercel.app/api/faucet",

  loadBps: 2500,
  /** Reject a quote whose premium exceeds this share of notional. */
  maxPremiumPct: 0.15,
  /** Refuse-to-resolve guards. */
  maxConfPct: 0.005,
  maxLagSecs: 120,
  /**
   * An attested fare is read and signed by a person, who cannot hit an
   * arbitrary second. Fare locks expire at a fixed 12:00 UTC and the operator
   * attests the settlement fare inside this window around it.
   */
  maxAttestedLagSecs: 3600,
  quoteTtlSecs: 30,
  /** Keeper resolve cadence, minutes (documented for the cron line in the README). */
  resolveIntervalMins: 15,
  /**
   * On-chain floor: initialize_market requires `end_ts > now + 300`, i.e.
   * STRICTLY more than 300s, not ">= 300" as llms.txt words it. 360 leaves
   * room for the seconds between building and landing the transaction.
   */
  minMarketDurationSecs: 301,
  recommendedMinDurationSecs: 360,

  fare: { kind: process.env.FARE_SOURCE_KIND || "manual" },
  keeperKeypair: process.env.KEEPER_KEYPAIR || "./keeper/keeper-keypair.json",
  allowSimulatedPrices: process.env.ALLOW_SIMULATED_PRICES === "1",
};

function assertDevnet(rpcUrl) {
  const url = rpcUrl || CONFIG.rpcUrl;
  if (!String(url).toLowerCase().includes("devnet")) {
    throw new Error(
      `Refusing to start: RPC URL ${url} does not contain "devnet". ` +
        "pm-AMM runs the same program id on mainnet with real USDC.",
    );
  }
}

assertDevnet();

module.exports = { CONFIG, assertDevnet };

export const CONFIG: {
  rpcUrl: string;
  pmAmmProgramId: string;
  usdcMint: string;
  faucetUrl: string;
  loadBps: number;
  maxPremiumPct: number;
  maxConfPct: number;
  maxLagSecs: number;
  maxAttestedLagSecs: number;
  quoteTtlSecs: number;
  resolveIntervalMins: number;
  minMarketDurationSecs: number;
  recommendedMinDurationSecs: number;
  fare: { kind: "manual" | "amadeus" };
  keeperKeypair: string;
  allowSimulatedPrices: boolean;
};
export function assertDevnet(rpcUrl?: string): void;

export const CONFIG: {
  rpcUrl: string;
  pmAmmProgramId: string;
  usdcMint: string;
  faucetUrl: string;
  loadBps: number;
  maxPremiumPct: number;
  maxConfPct: number;
  maxLagSecs: number;
  quoteTtlSecs: number;
  resolveIntervalMins: number;
  minMarketDurationSecs: number;
  recommendedMinDurationSecs: number;
  pyth: { hermesUrl: string; apiKey: string };
  fare: { kind: "manual" | "amadeus" };
  keeperKeypair: string;
  allowSimulatedPrices: boolean;
};
export function assertDevnet(rpcUrl?: string): void;

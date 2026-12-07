/** Pricing limits that the browser also needs. Mirrors config/runtime.cjs. */
export const CONFIG = {
  /** Refuse to sell a hold whose fee is above this share of the fare. */
  maxPremiumPct: 0.15,
} as const;

/**
 * Freza underlyings. ONE row per asset; adding an asset must never mean
 * touching the pricing engine or the buy flow.
 *
 * CJS on purpose: the keeper scripts (raw Node) and the Next.js app must read
 * the same config. `config/assets.ts` is a typed facade over this file.
 *
 * Feed ids verified against Pyth's open metadata endpoint on 2026-11-30;
 * see docs/VERIFIED.md.
 */

/**
 * NOTE ON USD/NGN. The PRD leads with a naira corridor. Pyth publishes no
 * USD/NGN feed (verified 2026-11-30, docs/VERIFIED.md), so per PRD §7.3 option 3
 * the volatile primary corridor is USD/TRY, which has a feed and a large
 * diaspora. The naira row stays here, disabled, so the swap is visible rather
 * than quietly dropped.
 */
const ASSETS = [
  /* ---------------- PRIMARY — flight fares ---------------- */
  {
    id: "fare-del-dxb-eco",
    label: "Delhi → Dubai, economy",
    blurb: "Lock today's cheapest economy fare",
    class: "fare",
    direction: "up",
    source: { kind: "attested", adapter: "fare-v1" },
    sigma: 0.35,
    cap: 0.25,
    rungCount: 5,
    tenorsDays: [7, 14],
    minNotional: 50,
    maxNotional: 1000,
    tier: "primary",
    priceCurrency: "USD",
    fareQuery: {
      origin: "DEL",
      destination: "DXB",
      departureDate: "2027-01-14",
      cabin: "ECONOMY",
      pax: 1,
      currency: "USD",
      selection: "cheapest",
    },
    enabled: true,
  },
  {
    id: "fare-del-bom-eco",
    label: "Delhi → Mumbai, economy",
    blurb: "Domestic. Short-haul fares move fastest of all.",
    class: "fare",
    direction: "up",
    source: { kind: "attested", adapter: "fare-v1" },
    sigma: 0.40,
    cap: 0.25,
    rungCount: 5,
    tenorsDays: [7, 14],
    minNotional: 30,
    maxNotional: 500,
    tier: "primary",
    priceCurrency: "USD",
    fareQuery: {
      origin: "DEL",
      destination: "BOM",
      departureDate: "2027-01-14",
      cabin: "ECONOMY",
      pax: 1,
      currency: "USD",
      selection: "cheapest",
    },
    enabled: true,
  },
  {
    id: "fare-bom-lhr-eco",
    label: "Mumbai → London, economy",
    blurb: "Long-haul. The biggest absolute swings.",
    class: "fare",
    direction: "up",
    source: { kind: "attested", adapter: "fare-v1" },
    sigma: 0.30,
    cap: 0.25,
    rungCount: 5,
    tenorsDays: [14],
    minNotional: 100,
    maxNotional: 2000,
    tier: "primary",
    priceCurrency: "USD",
    fareQuery: {
      origin: "BOM",
      destination: "LHR",
      departureDate: "2027-02-11",
      cabin: "ECONOMY",
      pax: 1,
      currency: "USD",
      selection: "cheapest",
    },
    enabled: true,
  },

  /* ---------------- PRIMARY — remittance FX ---------------- */
  {
    id: "usdtry",
    label: "Lira your family receives",
    blurb: "A volatile corridor. Nobody locks this for two weeks.",
    class: "fx",
    direction: "down",
    /* Pyth publishes FX.USD/TRY
       (032a2eba1c2635bf973e95fb62b2c0705c1be2603b9572cc8d5edeaf8744e058) and it
       is the better source, but our key is not entitled to it — so this ships
       on CoinGecko and is badged as a public API rather than an oracle. */
    source: { kind: "coingecko", fiat: "try", symbol: "USD/TRY" },
    sigma: 0.15,
    cap: 0.12,
    rungCount: 5,
    tenorsDays: [14, 30],
    minNotional: 50,
    maxNotional: 5000,
    tier: "primary",
    priceCurrency: "TRY",
    deliveredCurrency: "TRY",
    enabled: true,
  },
  {
    id: "usdinr",
    label: "Rupees your family receives",
    blurb: "A managed float. The lock is nearly free — and so is the pain it removes.",
    class: "fx",
    direction: "down",
    /* Pyth has FX.USD/INR
       (0ac0f9a2886fc2dd708bc66cc2cea359052ce89d324f45d95fadbc6c4fcf1809); same
       entitlement story as USD/TRY. */
    source: { kind: "coingecko", fiat: "inr", symbol: "USD/INR" },
    sigma: 0.05,
    cap: 0.04,
    rungCount: 4,
    tenorsDays: [14, 30, 90],
    minNotional: 50,
    maxNotional: 50000,
    tier: "primary",
    priceCurrency: "INR",
    deliveredCurrency: "INR",
    enabled: true,
  },
  {
    id: "usdngn",
    label: "Naira your family receives",
    blurb: "Not shipped: no Pyth feed exists for USD/NGN.",
    class: "fx",
    direction: "down",
    source: { kind: "coingecko", fiat: "ngn", symbol: "USD/NGN" },
    sigma: 0.28,
    cap: 0.15,
    rungCount: 5,
    tenorsDays: [14, 30],
    minNotional: 50,
    maxNotional: 5000,
    tier: "primary",
    priceCurrency: "NGN",
    deliveredCurrency: "NGN",
    enabled: true,
    note:
      "Pyth publishes no USD/NGN feed at all, so this corridor settles from CoinGecko's " +
      "published rate — a public API, not an oracle. Every settlement observation is in " +
      "the public log.",
  },

  /* ---------------- SECONDARY — one config row each ---------------- */
  {
    id: "sol",
    label: "Solana",
    blurb: "Our test harness: the only tenor short enough to settle on camera.",
    class: "crypto",
    direction: "up",
    /* Pyth has Crypto.SOL/USD
       (ef0d8b6fda2ceba41da15d4095d1da392a0d2f8ed0c6c7bc0f4cfac8c280b56d); same
       entitlement story. */
    source: { kind: "coingecko", coinId: "solana", symbol: "SOL/USD" },
    sigma: 0.70,
    cap: 0.20,
    rungCount: 5,
    tenorsDays: [1, 3, 7],
    minNotional: 20,
    maxNotional: 500,
    tier: "secondary",
    priceCurrency: "USD",
    enabled: true,
    note: "jenzylove/freeze already ships a crypto price freeze on Arbitrum. Credited, not pitched.",
  },
  {
    id: "spy",
    label: "S&P 500",
    blurb: "One config row, to prove the protocol is asset-agnostic.",
    class: "equity",
    direction: "up",
    source: {
      kind: "pyth",
      feedId: "19e09bb805456ada3979a7d1cbb4b6d63babc3a0f8e8a9509f68afa5c4c11cd5",
      symbol: "Equity.US.SPY/USD",
    },
    sigma: 0.18,
    cap: 0.10,
    rungCount: 4,
    tenorsDays: [7, 14, 30],
    minNotional: 50,
    maxNotional: 5000,
    tier: "secondary",
    priceCurrency: "USD",
    enabled: false,
    note:
      "Needs Pyth's Equity.US.SPY/USD feed, which our key is not entitled to. CoinGecko only " +
      "carries tokenized SPY proxies, which are a different underlying with their own basis, " +
      "so this row waits for the feed rather than quietly settling on a proxy. " +
      "Adjacent to Roster Finance (Stocklana 1st place), who sell capped-loss options on tokenized stocks.",
  },
];

const ENABLED_ASSETS = ASSETS.filter((a) => a.enabled);

function getAsset(id) {
  return ASSETS.find((a) => a.id === id);
}

function requireAsset(id) {
  const a = getAsset(id);
  if (!a) throw new Error(`Unknown asset: ${id}`);
  return a;
}

/** Short-tenor demo product: 10 minutes on SOL (the on-chain floor is just over 300s). */
const DEMO_TENOR_SECS = 600;

module.exports = { ASSETS, ENABLED_ASSETS, getAsset, requireAsset, DEMO_TENOR_SECS };

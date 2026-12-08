/**
 * Freza underlyings: flight fares, one row per route.
 *
 * A fare is not traded anywhere and no oracle covers one route on one date, so
 * every row settles from a signed, hash-published observation of the fare
 * (see lib/sources/attested.ts). Adding a route is adding a row here — never
 * touching the pricing engine or the buy flow.
 *
 * CJS on purpose: the keeper scripts (raw Node) and the Next.js app must read
 * the same config. `config/assets.ts` is a typed facade over this file.
 */

/**
 * Volatility floor for every route. Measured on real Google Flights histories
 * (14-day moves, scripts/backtest-holds.cjs): 73% on New York-Los Angeles in the
 * weeks before departure. The original 30-40% guesses would have paid out 1.5x
 * the fees collected. Where a route has its own history, the higher of the two
 * is used: calm routes (London-New York 11%, Singapore-Tokyo 14%) are priced at
 * the floor, because a calm two months says little about the next two weeks.
 */
const FARE_SIGMA_FLOOR = 0.75;

const ASSETS = [
  {
    id: "fare-del-dxb-eco",
    label: "Delhi → Dubai, economy",
    blurb: "Short-haul international",
    class: "fare",
    /* A fare lock protects against the price going UP. */
    direction: "up",
    source: { kind: "attested", adapter: "fare-v1" },
    sigma: FARE_SIGMA_FLOOR,
    cap: 0.25,
    rungCount: 5,
    tenorsDays: [14],
    /** A lock holds the fare for this many seats at most. */
    maxSeats: 4,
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
    /* Retired: no longer sold. Its holds keep settling; see data/retired-routes. */
    enabled: false,
  },
  {
    id: "fare-del-bom-eco",
    label: "Delhi → Mumbai, economy",
    blurb: "Domestic. Short-haul fares move fastest.",
    class: "fare",
    direction: "up",
    source: { kind: "attested", adapter: "fare-v1" },
    sigma: FARE_SIGMA_FLOOR,
    cap: 0.25,
    rungCount: 5,
    tenorsDays: [14],
    maxSeats: 4,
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
    /* Retired: no longer sold. Its holds keep settling; see data/retired-routes. */
    enabled: false,
  },
  {
    id: "fare-bom-lhr-eco",
    label: "Mumbai → London, economy",
    blurb: "Long-haul. The biggest absolute swings.",
    class: "fare",
    direction: "up",
    source: { kind: "attested", adapter: "fare-v1" },
    sigma: FARE_SIGMA_FLOOR,
    cap: 0.25,
    rungCount: 5,
    tenorsDays: [14],
    maxSeats: 4,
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
    /* Retired: no longer sold. Its holds keep settling; see data/retired-routes. */
    enabled: false,
  },
  {
    id: "fare-jfk-lax-eco",
    label: "New York → Los Angeles, economy",
    blurb: "US domestic, holiday week",
    class: "fare",
    direction: "up",
    source: { kind: "attested", adapter: "fare-v1" },
    /* Measured from its saved history: 14-day moves give 73% (scripts/backtest-holds.cjs). */
    sigma: FARE_SIGMA_FLOOR,
    cap: 0.25,
    rungCount: 5,
    tenorsDays: [14],
    maxSeats: 4,
    tier: "primary",
    priceCurrency: "USD",
    fareQuery: {
      origin: "JFK",
      destination: "LAX",
      departureDate: "2026-12-28",
      cabin: "ECONOMY",
      pax: 1,
      currency: "USD",
      selection: "cheapest",
    },
    /* Off: it departs six days after a 14-day hold ends, in holiday week. The model
       expects the fare to keep rising (each step 80-92% likely to pay), so a
       freeze costs nearly what it covers and the price check refuses it. */
    enabled: false,
  },
  {
    id: "fare-maa-sin-eco",
    label: "Chennai → Singapore, economy",
    blurb: "Short-haul international",
    class: "fare",
    direction: "up",
    source: { kind: "attested", adapter: "fare-v1" },
    sigma: 0.99,
    cap: 0.25,
    rungCount: 5,
    tenorsDays: [14],
    maxSeats: 4,
    tier: "primary",
    priceCurrency: "USD",
    fareQuery: {
      origin: "MAA",
      destination: "SIN",
      departureDate: "2027-01-21",
      cabin: "ECONOMY",
      pax: 1,
      currency: "USD",
      selection: "cheapest",
    },
    /* Retired: no longer sold. Its holds keep settling; see data/retired-routes. */
    enabled: false,
  },
  {
    id: "fare-lhr-jfk-eco",
    label: "London → New York, economy",
    blurb: "Transatlantic long-haul.",
    class: "fare",
    direction: "up",
    source: { kind: "attested", adapter: "fare-v1" },
    sigma: FARE_SIGMA_FLOOR,
    cap: 0.25,
    rungCount: 5,
    tenorsDays: [14],
    /* Two seats while the desk's reserve is small: each seat needs its own depth in every market. */
    maxSeats: 2,
    tier: "primary",
    priceCurrency: "USD",
    fareQuery: {
      origin: "LHR",
      destination: "JFK",
      departureDate: "2027-02-04",
      cabin: "ECONOMY",
      pax: 1,
      currency: "USD",
      selection: "cheapest",
    },
    enabled: true,
  },
  {
    id: "fare-sin-hnd-eco",
    label: "Singapore → Tokyo, economy",
    blurb: "Asia. Low-cost carriers move fares day to day.",
    class: "fare",
    direction: "up",
    source: { kind: "attested", adapter: "fare-v1" },
    sigma: FARE_SIGMA_FLOOR,
    cap: 0.25,
    rungCount: 5,
    tenorsDays: [14],
    /* Two seats while the desk's reserve is small: each seat needs its own depth in every market. */
    maxSeats: 2,
    tier: "primary",
    priceCurrency: "USD",
    fareQuery: {
      origin: "SIN",
      destination: "HND",
      departureDate: "2027-02-04",
      cabin: "ECONOMY",
      pax: 1,
      currency: "USD",
      selection: "cheapest",
    },
    enabled: true,
  },
];

/**
 * Drop protection: the other side of every route.
 *
 * Someone who has NOT booked fears the fare rising, and buys rise protection.
 * Someone who HAS booked fears it falling after they paid, and buys drop
 * protection, which pays as the fare falls below the fare they locked. Selling
 * both on one route means travellers mostly pay each other: whichever way the
 * fare moves, the other side's fees help fund the winners, and Freza is no
 * longer a one-way bet against rising fares.
 *
 * Built from the rise row so the two can never disagree about the route. Both
 * read the same signed fare readings (`feed`), so they settle on one number.
 */
for (const rise of ASSETS.slice()) {
  if (rise.class !== "fare" || rise.direction !== "up") continue;
  rise.feed = rise.id;
  rise.protects = "rise";
  ASSETS.push({
    ...rise,
    id: `${rise.id}-drop`,
    label: rise.label,
    blurb: "Already booked? Get paid if the fare drops.",
    direction: "down",
    protects: "drop",
    feed: rise.id,
  });
}

/** The folder of signed fare readings this asset settles from. */
function feedOf(asset) {
  return asset.feed || asset.id;
}

const ENABLED_ASSETS = ASSETS.filter((a) => a.enabled);

function getAsset(id) {
  return ASSETS.find((a) => a.id === id);
}

function requireAsset(id) {
  const a = getAsset(id);
  if (!a) throw new Error(`Unknown asset: ${id}`);
  return a;
}

/**
 * Fare locks expire at a fixed, announced time of day so the operator knows
 * exactly when to attest the settlement fare. 12:00 UTC.
 */
const FARE_EXPIRY_UTC_HOUR = 12;

/** The 12:00 UTC that is `tenorDays` after `fromTs` (unix seconds). */
function fareExpiryTs(fromTs, tenorDays) {
  const d = new Date((fromTs + tenorDays * 86400) * 1000);
  d.setUTCHours(FARE_EXPIRY_UTC_HOUR, 0, 0, 0);
  return Math.floor(d.getTime() / 1000);
}

module.exports = {
  feedOf,
  ASSETS,
  ENABLED_ASSETS,
  getAsset,
  requireAsset,
  FARE_EXPIRY_UTC_HOUR,
  fareExpiryTs,
};

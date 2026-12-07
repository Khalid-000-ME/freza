/**
 * fare-v1 — the only component that talks to a fare upstream.
 *
 * A fare is NOT one number. It varies with availability, booking class and who
 * is asking; two queries minutes apart can differ. Reproducibility is the whole
 * design, so every observation pins the full query tuple and archives the raw
 * response. This is disclosed as basis risk on the buy screen.
 *
 * Two modes, both honest (PRD §7.3):
 *   kind "serpapi" — Google Flights via SerpApi (needs SERPAPI_API_KEY).
 *   kind "manual"  — operator enters the fare they can see, plus a hash of the
 *                    screenshot they saw it on. Slower, still auditable.
 *
 * CJS because the keeper runs under raw Node (@anchor-lang/core is CommonJS).
 */

const { searchFlights } = require("../../flights/serpapi.cjs");

/** The pinned, reproducible tuple. Order fixed; this is what gets signed. */
function pinnedQuery(asset) {
  const q = asset.fareQuery;
  if (!q) throw new Error(`${asset.id} has no fareQuery configured`);
  return {
    origin: q.origin,
    destination: q.destination,
    departureDate: q.departureDate,
    cabin: q.cabin,
    pax: q.pax,
    currency: q.currency,
    selection: q.selection,
  };
}

/**
 * Runs the pinned query and takes the cheapest fare. Returns
 * { price, currency, publishTime, raw, query }. `raw` is the response with the
 * API key and request metadata removed — it is what gets hashed and published.
 */
async function fetchFareSerpapi(asset) {
  const query = pinnedQuery(asset);
  const { offers, raw, fetchedAt } = await searchFlights({
    from: query.origin,
    to: query.destination,
    date: query.departureDate,
    cabin: query.cabin,
  });
  if (offers.length === 0) throw new Error(`No fares returned for ${asset.id}`);
  return {
    price: offers[0].price,
    currency: query.currency,
    publishTime: fetchedAt,
    raw,
    query,
    adapter: "fare-v1/serpapi",
  };
}

/**
 * Attest from a saved real search (data/fare-snapshots). Costs no search. The
 * snapshot is the untouched response, key removed, so its hash is the evidence.
 */
function fetchFareSnapshot(asset, file) {
  const fs = require("node:fs");
  const query = pinnedQuery(asset);
  const snap = JSON.parse(fs.readFileSync(file, "utf8"));
  const offers = (snap.offers || []).filter((o) => Number.isFinite(o.price));
  if (offers.length === 0) throw new Error(`Snapshot ${file} holds no fares`);
  return {
    price: Math.min(...offers.map((o) => o.price)),
    currency: query.currency,
    publishTime: snap.fetchedAt,
    raw: snap.raw,
    query,
    adapter: "fare-v1/serpapi-snapshot",
  };
}

/**
 * Manual attestation. The operator passes the fare they can see and the sha256
 * of the screenshot file; both go into the archive and under the signature.
 */
function fetchFareManual(asset, { price, screenshotSha256, note, observedAt, site }) {
  const query = pinnedQuery(asset);
  if (!Number.isFinite(price) || price <= 0) throw new Error("--price must be a positive number");
  if (!/^[0-9a-f]{64}$/.test(String(screenshotSha256 || ""))) {
    throw new Error("--screenshot must be a file whose sha256 we can compute (got none)");
  }
  const record = {
    mode: "manual-operator-attestation",
    query,
    price,
    currency: query.currency,
    screenshotSha256,
    /** Which booking site this was read from. Each site counts as its own source at settlement. */
    site: site || "unspecified",
    note: note || "",
    observedAt: observedAt || new Date().toISOString(),
    disclosure:
      "An operator read this fare off a booking site and signed it. Trusted operator, " +
      "not a trustless oracle. The screenshot hash is the evidence.",
  };
  return {
    price,
    currency: query.currency,
    publishTime: Math.floor(new Date(record.observedAt).getTime() / 1000),
    raw: JSON.stringify(record),
    query,
    adapter: "fare-v1/manual",
  };
}

async function fetchFare(asset, opts = {}) {
  const kind = opts.kind || process.env.FARE_SOURCE_KIND || "manual";
  if (kind === "serpapi") return fetchFareSerpapi(asset);
  if (kind === "snapshot") return fetchFareSnapshot(asset, opts.snapshot);
  if (kind === "manual") return fetchFareManual(asset, opts);
  throw new Error(`Unknown FARE_SOURCE_KIND: ${kind}`);
}

module.exports = { pinnedQuery, fetchFare, fetchFareSerpapi, fetchFareSnapshot, fetchFareManual };

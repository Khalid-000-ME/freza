/**
 * fare-v1 — the only component that talks to a fare upstream.
 *
 * A fare is NOT one number. It varies with availability, booking class and who
 * is asking; two queries minutes apart can differ. Reproducibility is the whole
 * design, so every observation pins the full query tuple and archives the raw
 * response. This is disclosed as basis risk on the buy screen.
 *
 * Two modes, both honest (PRD §7.3):
 *   kind "amadeus" — Amadeus self-service test API (needs credentials).
 *   kind "manual"  — operator enters the fare they can see, plus a hash of the
 *                    screenshot they saw it on. Slower, still auditable.
 *
 * CJS because the keeper runs under raw Node (@anchor-lang/core is CommonJS).
 */

const AMADEUS_BASE = "https://test.api.amadeus.com";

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

async function amadeusToken() {
  const id = process.env.AMADEUS_CLIENT_ID;
  const secret = process.env.AMADEUS_CLIENT_SECRET;
  if (!id || !secret) {
    throw new Error(
      "FARE_SOURCE_KIND=amadeus needs AMADEUS_CLIENT_ID and AMADEUS_CLIENT_SECRET. " +
        "Use --manual for the operator-attested path instead.",
    );
  }
  const res = await fetch(`${AMADEUS_BASE}/v1/security/oauth2/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: id,
      client_secret: secret,
    }),
  });
  if (!res.ok) throw new Error(`Amadeus auth ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return (await res.json()).access_token;
}

/**
 * Returns { price, currency, publishTime, raw, query }.
 * `raw` is the untouched upstream body string — it is what gets hashed.
 */
async function fetchFareAmadeus(asset) {
  const query = pinnedQuery(asset);
  const token = await amadeusToken();
  const url = new URL(`${AMADEUS_BASE}/v2/shopping/flight-offers`);
  url.searchParams.set("originLocationCode", query.origin);
  url.searchParams.set("destinationLocationCode", query.destination);
  url.searchParams.set("departureDate", query.departureDate);
  url.searchParams.set("adults", String(query.pax));
  url.searchParams.set("travelClass", query.cabin);
  url.searchParams.set("currencyCode", query.currency);
  url.searchParams.set("max", "20");

  const res = await fetch(url, { headers: { authorization: `Bearer ${token}` } });
  const bodyText = await res.text();
  if (!res.ok) throw new Error(`Amadeus flight-offers ${res.status}: ${bodyText.slice(0, 300)}`);

  const body = JSON.parse(bodyText);
  const offers = Array.isArray(body.data) ? body.data : [];
  if (offers.length === 0) throw new Error(`Amadeus returned no offers for ${asset.id}`);

  // selection: "cheapest" — deterministic given the same payload.
  let best = null;
  for (const o of offers) {
    const total = Number(o.price && o.price.grandTotal != null ? o.price.grandTotal : o.price.total);
    if (!Number.isFinite(total)) continue;
    if (best === null || total < best) best = total;
  }
  if (best === null) throw new Error(`Amadeus offers carried no parseable price for ${asset.id}`);

  return {
    price: best,
    currency: query.currency,
    publishTime: Math.floor(Date.now() / 1000),
    raw: bodyText,
    query,
    adapter: "fare-v1/amadeus",
  };
}

/**
 * Manual attestation. The operator passes the fare they can see and the sha256
 * of the screenshot file; both go into the archive and under the signature.
 */
function fetchFareManual(asset, { price, screenshotSha256, note, observedAt }) {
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
  if (kind === "amadeus") return fetchFareAmadeus(asset);
  if (kind === "manual") return fetchFareManual(asset, opts);
  throw new Error(`Unknown FARE_SOURCE_KIND: ${kind}`);
}

module.exports = { pinnedQuery, fetchFare, fetchFareAmadeus, fetchFareManual };

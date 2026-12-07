/**
 * Live fares from SerpApi's Google Flights engine.
 *
 * Shape verified against https://serpapi.com/google-flights-api (2026-12-07):
 * GET https://serpapi.com/search?engine=google_flights&api_key=…, with results
 * in `best_flights` / `other_flights` and context in `price_insights`.
 * Free plan: 250 searches a month, 50 an hour. Cached hits do not count.
 *
 * Always searched for ONE adult, one way, in USD, so every price is per person.
 * CJS so the web app and the keeper's fare attestation share one client.
 */
const ENDPOINT = "https://serpapi.com/search";
const CABINS = { ECONOMY: "1", PREMIUM_ECONOMY: "2", BUSINESS: "3", FIRST: "4" };

class FlightSearchError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

/** Remove the API key and request metadata before anything is stored or published. */
function scrub(body, key) {
  const { search_metadata, ...rest } = body;
  const text = JSON.stringify(rest);
  return key ? text.split(key).join("[redacted]") : text;
}

function parseSegment(s) {
  return {
    from: s.departure_airport?.id ?? "",
    to: s.arrival_airport?.id ?? "",
    /* Local airport time, "YYYY-MM-DD HH:MM". Never converted. */
    departs: s.departure_airport?.time ?? "",
    arrives: s.arrival_airport?.time ?? "",
    airline: s.airline ?? "",
    flightNumber: s.flight_number ?? "",
  };
}

function parseOffers(body) {
  const rows = [...(body.best_flights ?? []), ...(body.other_flights ?? [])];
  return rows
    .filter((r) => Number.isFinite(r.price) && r.price > 0 && Array.isArray(r.flights) && r.flights.length)
    .map((r, i) => {
      const segments = r.flights.map(parseSegment);
      return {
        id: `${segments.map((s) => s.flightNumber.replace(/\s+/g, "")).join("-")}-${i}`,
        price: r.price,
        durationMins: r.total_duration ?? 0,
        stops: segments.length - 1,
        via: (r.layovers ?? []).map((l) => l.id).filter(Boolean),
        airline: [...new Set(segments.map((s) => s.airline))].join(", "),
        logo: r.airline_logo ?? "",
        segments,
      };
    })
    .sort((a, b) => a.price - b.price);
}

function parseInsights(body) {
  const p = body.price_insights;
  if (!p) return null;
  const history = Array.isArray(p.price_history)
    ? p.price_history
        .filter((x) => Array.isArray(x) && Number.isFinite(x[0]) && Number.isFinite(x[1]))
        .map(([t, price]) => ({ t, price }))
    : [];
  return {
    level: p.price_level ?? null,
    typicalRange: Array.isArray(p.typical_price_range) ? p.typical_price_range : null,
    lowest: p.lowest_price ?? null,
    history,
  };
}

/**
 * Google Flights sometimes answers a valid query with "no results"
 * (search_information.flights_results_state "Fully empty") and SerpApi then
 * caches that empty answer for an hour. Seen on 2026-12-07: JFK to LAX came back
 * empty, then returned 31 flights with the cache bypassed. So an empty answer is
 * retried once with no_cache before it is believed.
 */
async function searchFlights(q, opts = {}) {
  const first = await searchOnce(q, opts, false);
  if (first.offers.length > 0) return first;
  return searchOnce(q, opts, true);
}

async function searchOnce({ from, to, date, cabin = "ECONOMY" }, { key = process.env.SERPAPI_API_KEY } = {}, fresh) {
  if (!key) {
    throw new FlightSearchError("no-key", "Live fares need a SerpApi key. Add SERPAPI_API_KEY to .env.local.");
  }
  const url = new URL(ENDPOINT);
  url.search = new URLSearchParams({
    engine: "google_flights",
    departure_id: from,
    arrival_id: to,
    outbound_date: date,
    type: "2",
    travel_class: CABINS[cabin] ?? "1",
    adults: "1",
    currency: "USD",
    hl: "en",
    ...(fresh ? { no_cache: "true" } : {}),
    api_key: key,
  }).toString();

  let res;
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  } catch {
    /* Never surface the URL: it carries the key. */
    throw new FlightSearchError("network", "Could not reach the fare service. Try again.");
  }
  const body = await res.json().catch(() => ({}));
  if (res.status === 401) throw new FlightSearchError("bad-key", "SerpApi rejected the key.");
  if (res.status === 429) throw new FlightSearchError("quota", "The free search allowance is used up for now.");

  const offers = parseOffers(body);
  if (!res.ok || body.error) {
    /* "No results" arrives as an error string; that is an answer, not a failure. */
    if (!/hasn't returned any results/i.test(body.error ?? "")) {
      throw new FlightSearchError("upstream", String(body.error ?? `fare service returned ${res.status}`).slice(0, 160));
    }
  }
  return {
    offers,
    insights: parseInsights(body),
    fetchedAt: Math.floor(Date.now() / 1000),
    raw: scrub(body, key),
  };
}

module.exports = { searchFlights, parseOffers, parseInsights, scrub, FlightSearchError, CABINS };

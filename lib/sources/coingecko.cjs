/**
 * CoinGecko price source.
 *
 * IT IS NOT AN ORACLE. It is a centralized REST API read over HTTPS, so any
 * product settled from it is trusted-operator — the same trust class as our
 * attested fares, not the same as Pyth. The UI badges it as "Public API", the
 * settlement log records every observation, and `docs/VERIFIED.md` says so.
 * Pyth remains the preferred source for anything it covers.
 *
 * Two shapes of asset:
 *   crypto — /simple/price?ids=<coinId>&vs_currencies=usd
 *   fiat   — /exchange_rates, which quotes every currency against BTC, so
 *            USD/XXX = rates[xxx] / rates[usd]. Going through BTC avoids the
 *            stablecoin peg basis you inherit by proxying USD with USDT
 *            (measured: tether printed 0.999128, a 0.09% error on every rate).
 *
 * No confidence interval is published, so `conf` is 0 and the wide-confidence
 * guard cannot apply here. The staleness guard still does, via the API's own
 * `last_updated_at` for crypto and the request time for fiat.
 *
 * CJS so the keeper (raw Node) and the Next.js app share one implementation.
 */
const FREE_BASE = "https://api.coingecko.com/api/v3";
const PRO_BASE = "https://pro-api.coingecko.com/api/v3";

function apiKey() {
  return process.env.COINGECKO_API_KEY || "";
}

/** Demo keys go on the free host, pro keys on the pro host. */
function isPro() {
  return process.env.COINGECKO_PLAN === "pro";
}

function headers() {
  const key = apiKey();
  const h = { accept: "application/json" };
  if (!key) return h;
  if (isPro()) h["x-cg-pro-api-key"] = key;
  else h["x-cg-demo-api-key"] = key;
  return h;
}

async function get(path, params) {
  const base = apiKey() && isPro() ? PRO_BASE : FREE_BASE;
  const url = new URL(base + path);
  for (const [k, v] of Object.entries(params || {})) url.searchParams.set(k, v);

  const res = await fetch(url, { headers: headers() });
  if (res.status === 429) {
    throw new Error(
      "CoinGecko rate limit (429). The free tier allows only a few calls a minute; " +
        "set COINGECKO_API_KEY, or wait.",
    );
  }
  if (res.status === 401 || res.status === 403) {
    throw new Error(`CoinGecko rejected the key (${res.status}). Check COINGECKO_API_KEY.`);
  }
  if (!res.ok) throw new Error(`CoinGecko ${res.status}: ${(await res.text()).slice(0, 180)}`);
  return res.json();
}

/** Spot price of a crypto asset in USD. */
async function cryptoSpot(coinId) {
  const json = await get("/simple/price", {
    ids: coinId,
    vs_currencies: "usd",
    include_last_updated_at: "true",
    precision: "8",
  });
  const row = json[coinId];
  if (!row || typeof row.usd !== "number") {
    throw new Error(`CoinGecko returned no USD price for "${coinId}"`);
  }
  return {
    price: row.usd,
    conf: 0,
    publishTime: row.last_updated_at || Math.floor(Date.now() / 1000),
    sourceKind: "api",
    label: `coingecko:${coinId}`,
  };
}

/** How many units of `fiat` one USD buys, via the BTC cross. */
async function fiatSpot(fiat) {
  const code = String(fiat).toLowerCase();
  const json = await get("/exchange_rates", {});
  const rates = json && json.rates;
  if (!rates || !rates.usd || !rates[code]) {
    throw new Error(`CoinGecko /exchange_rates has no rate for "${code}"`);
  }
  const price = rates[code].value / rates.usd.value;
  if (!Number.isFinite(price) || price <= 0) {
    throw new Error(`CoinGecko produced a non-positive USD/${code.toUpperCase()}`);
  }
  return {
    price,
    conf: 0,
    /* /exchange_rates carries no timestamp, so the read time is the honest one. */
    publishTime: Math.floor(Date.now() / 1000),
    sourceKind: "api",
    label: `coingecko:usd${code}`,
  };
}

/**
 * @param source { kind: "coingecko", coinId?: string, fiat?: string }
 */
async function coingeckoSpot(source) {
  if (source.coinId) return cryptoSpot(source.coinId);
  if (source.fiat) return fiatSpot(source.fiat);
  throw new Error("coingecko source needs either coinId or fiat");
}

/**
 * Settlement price.
 *
 * The free tier's history is daily granularity, which is far too coarse for a
 * ten-minute product, so settlement reads the CURRENT price and the caller must
 * check it against expiry with the staleness guard. That makes it an operator
 * observation taken at resolution time — which is why every one is written to
 * the public settlement log with its timestamp.
 */
async function coingeckoSettlement(source, atTs) {
  const obs = await coingeckoSpot(source);
  return { ...obs, label: `${obs.label}@resolve` };
}

module.exports = { coingeckoSpot, coingeckoSettlement, cryptoSpot, fiatSpot };

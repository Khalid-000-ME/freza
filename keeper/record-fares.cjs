/**
 * Record today's cheapest fare for every route with a hold on sale, once a day.
 *
 *   npm run record-fares
 *
 * Builds the daily fare history the margin and volatility measurements need
 * (lib/fareHistory.cjs). Google's own history covers only about 60 days, and
 * some routes come back with none, so this keeps every route's growing. Each
 * route costs at most one search a day, and none if someone booked on it today: booking saves the
 * day's search (data/booking-fares) and this reuses it, and this saves its own
 * search there for bookings to reuse.
 *
 * Needs SERPAPI_API_KEY (from the environment or .env.local).
 */
const fs = require("node:fs");
const path = require("node:path");
const { ASSETS } = require("../config/assets.cjs");
const { searchFlights } = require("../lib/flights/serpapi.cjs");
const { routeKey, recordFare, historyFor } = require("../lib/fareHistory.cjs");

const ROOT = path.join(__dirname, "..", "data");

function serpKey() {
  if (process.env.SERPAPI_API_KEY) return process.env.SERPAPI_API_KEY;
  const env = path.join(__dirname, "..", ".env.local");
  if (!fs.existsSync(env)) return "";
  const line = fs.readFileSync(env, "utf8").split("\n").find((l) => l.startsWith("SERPAPI_API_KEY="));
  return line ? line.slice("SERPAPI_API_KEY=".length).trim() : "";
}

(async () => {
  const now = Math.floor(Date.now() / 1000);
  const products = JSON.parse(fs.readFileSync(path.join(ROOT, "products.json"), "utf8"));
  const list = Array.isArray(products) ? products : products.products;
  const onSale = new Set(list.filter((p) => p.status === "open" && p.expiryTs > now).map((p) => p.assetId));
  const routes = new Map();
  for (const a of ASSETS) if (onSale.has(a.id) && a.fareQuery) routes.set(routeKey(a.fareQuery), a.fareQuery);

  const day = new Date().toISOString().slice(0, 10);
  for (const [route, q] of routes) {
    const cache = path.join(ROOT, "booking-fares", `${route}-${day}.json`);
    let saved = null;
    try {
      saved = JSON.parse(fs.readFileSync(cache, "utf8"));
    } catch {}
    if (!saved) {
      try {
        const { offers } = await searchFlights(
          { from: q.origin, to: q.destination, date: q.departureDate, cabin: q.cabin },
          { key: serpKey() },
        );
        if (offers.length === 0) throw new Error("no flights found");
        offers.sort((a, b) => a.price - b.price);
        saved = { fare: offers[0].price, offers, fetchedAt: now, day };
        fs.mkdirSync(path.dirname(cache), { recursive: true });
        fs.writeFileSync(cache, JSON.stringify(saved));
      } catch (e) {
        console.error(`[record-fares] ${route}: ${e.message}`);
        continue;
      }
    }
    recordFare(route, saved.fetchedAt, saved.fare);
    console.log(`[record-fares] ${route}: $${saved.fare} (${historyFor(route).length} days of history)`);
  }
})();

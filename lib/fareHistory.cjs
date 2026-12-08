/**
 * Daily fare histories, one per route: the cheapest fare for the departure
 * date, once a day.
 *
 * Two sources, merged by day:
 *  - Google's own price history, which comes with some searches
 *    (data/fare-snapshots, insights.history). Not every route has one, and
 *    it only covers the last 60 days or so.
 *  - Our own record (data/fare-history/<route>.json): the cheapest fare of every
 *    search we make, at most one a day, kept so a route with no Google history
 *    builds one, and every route keeps growing past Google's 60 days.
 *
 * CJS so the keeper, the scripts and the app share it.
 */
const fs = require("node:fs");
const path = require("node:path");

/* Next.js bundles this file, and then __dirname is not the repo: fall back to the working directory. */
const besideRepo = path.join(__dirname, "..", "data");
const ROOT = fs.existsSync(path.join(besideRepo, "fare-snapshots")) ? besideRepo : path.join(process.cwd(), "data");
const SNAPSHOTS = path.join(ROOT, "fare-snapshots");
const OWN = path.join(ROOT, "fare-history");

/** "LHR-JFK-2027-02-04-ECONOMY": one departure, one cabin. */
function routeKey(q) {
  return `${q.origin}-${q.destination}-${q.departureDate}-${q.cabin}`;
}

const dayOf = (t) => new Date(t * 1000).toISOString().slice(0, 10);

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return fallback;
  }
}

/** Record today's cheapest fare for a route. One point a day: a later reading the same day replaces it. */
function recordFare(route, t, price) {
  if (!(price > 0)) return;
  fs.mkdirSync(OWN, { recursive: true });
  const file = path.join(OWN, `${route}.json`);
  const day = dayOf(t);
  const points = readJson(file, []).filter((p) => dayOf(p.t) !== day);
  points.push({ t, price });
  points.sort((a, b) => a.t - b.t);
  fs.writeFileSync(file, JSON.stringify(points, null, 1) + "\n");
}

/** One route's daily prices, oldest first, Google's history and ours merged by day (ours wins). */
function historyFor(route) {
  const byDay = new Map();
  for (const p of readJson(path.join(SNAPSHOTS, `${route}.json`), {}).insights?.history ?? []) byDay.set(dayOf(p.t), p);
  for (const p of readJson(path.join(OWN, `${route}.json`), [])) byDay.set(dayOf(p.t), p);
  return [...byDay.values()].sort((a, b) => a.t - b.t);
}

/** Every route we have any history for. */
function histories() {
  const names = new Set();
  for (const dir of [SNAPSHOTS, OWN]) {
    for (const f of fs.existsSync(dir) ? fs.readdirSync(dir) : []) if (f.endsWith(".json")) names.add(f.slice(0, -5));
  }
  return [...names].sort().map((route) => {
    const points = historyFor(route);
    return { route, points, prices: points.map((p) => p.price) };
  });
}

module.exports = { routeKey, recordFare, historyFor, histories };

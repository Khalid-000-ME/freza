import { promises as fs } from "node:fs";
import path from "node:path";
import os from "node:os";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ASSETS } from "@/config/assets";
import { airport } from "@/lib/flights/airports";
import { FlightSearchError, searchFlights, type FlightResults } from "@/lib/flights/serpapi.cjs";
import { loadProducts, onSale } from "@/lib/products";

export const dynamic = "force-dynamic";

/**
 * "live" (default whenever a SerpApi key is set): search Google Flights through
 * SerpApi, cached for hours, and fall back to a saved search of the same query
 * if the upstream call fails. "saved": serve only searches captured earlier,
 * from data/fare-snapshots, and never call the API.
 */
const MODE = process.env.FARE_SEARCH_MODE === "saved" || !process.env.SERPAPI_API_KEY ? "saved" : "live";
const SNAPSHOTS = path.join(process.cwd(), "data", "fare-snapshots");

const Query = z.object({
  from: z.string().regex(/^[A-Z]{3}$/),
  to: z.string().regex(/^[A-Z]{3}$/),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  cabin: z.enum(["ECONOMY", "PREMIUM_ECONOMY", "BUSINESS", "FIRST"]).default("ECONOMY"),
});

/* The free plan is 250 searches a month, so every answer is reused for hours. */
const TTL_SECS = 6 * 3600;
/* An empty answer is often a passing upstream failure; do not keep it long. */
const EMPTY_TTL_SECS = 10 * 60;
const CACHE_DIR = path.join(os.tmpdir(), "freza-fares");
const memory = new Map<string, FlightResults>();
const spent = new Map<string, number[]>();

/** Uncached searches allowed per hour: per visitor, and for everyone together. */
function allow(ip: string): boolean {
  const since = Date.now() - 3_600_000;
  const recent = (k: string) => (spent.get(k) ?? []).filter((t) => t > since);
  if (recent(ip).length >= 12 || recent("*").length >= 40) return false;
  for (const k of [ip, "*"]) spent.set(k, [...recent(k), Date.now()]);
  return true;
}

async function cached(key: string): Promise<FlightResults | null> {
  const now = Date.now() / 1000;
  let hit = memory.get(key) ?? null;
  if (!hit) {
    hit = await fs
      .readFile(path.join(CACHE_DIR, `${key}.json`), "utf8")
      .then((t) => JSON.parse(t) as FlightResults)
      .catch(() => null);
  }
  if (!hit) return null;
  const ttl = hit.offers.length > 0 ? TTL_SECS : EMPTY_TTL_SECS;
  return now - hit.fetchedAt < ttl ? hit : null;
}

export async function GET(req: Request) {
  const parsed = Query.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!parsed.success) return NextResponse.json({ error: "Pick both airports and a date." }, { status: 400 });
  const q = parsed.data;

  if (!airport(q.from) || !airport(q.to)) {
    return NextResponse.json({ error: "Unknown airport code." }, { status: 400 });
  }
  if (q.from === q.to) return NextResponse.json({ error: "Origin and destination match." }, { status: 400 });
  if (q.date < new Date().toISOString().slice(0, 10)) {
    return NextResponse.json({ error: "That date has passed." }, { status: 400 });
  }

  const key = `${q.from}-${q.to}-${q.date}-${q.cabin}`;
  let results: FlightResults | null = null;

  if (MODE === "saved") {
    results = await fs
      .readFile(path.join(SNAPSHOTS, `${key}.json`), "utf8")
      .then((t) => JSON.parse(t) as FlightResults)
      .catch(() => null);
    if (!results) {
      return NextResponse.json(
        { error: "Only the saved routes are available right now. Pick one of the routes below.", code: "not-saved" },
        { status: 404 },
      );
    }
  } else {
    results = await cached(key);
  }

  if (!results) {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
    if (!process.env.SERPAPI_API_KEY) {
      return NextResponse.json(
        { error: "Live fares need a SerpApi key. Add SERPAPI_API_KEY to .env.local.", code: "no-key" },
        { status: 503 },
      );
    }
    if (!allow(ip)) {
      return NextResponse.json({ error: "Too many new searches. Try again in an hour." }, { status: 429 });
    }
    try {
      results = await searchFlights(q);
    } catch (e) {
      /* Upstream trouble: a saved real search of the same query still beats an error. */
      const saved = await fs
        .readFile(path.join(SNAPSHOTS, `${key}.json`), "utf8")
        .then((t) => JSON.parse(t) as FlightResults)
        .catch(() => null);
      if (saved) return respond(saved, q);
      const code = e instanceof FlightSearchError ? e.code : "upstream";
      return NextResponse.json(
        { error: e instanceof FlightSearchError ? e.message : "Fare search failed.", code },
        { status: code === "quota" ? 429 : 502 },
      );
    }
    memory.set(key, results);
    await fs
      .mkdir(CACHE_DIR, { recursive: true })
      .then(() => fs.writeFile(path.join(CACHE_DIR, `${key}.json`), JSON.stringify(results)))
      .catch(() => {});
  }

  return respond(results, q);
}

async function respond(results: FlightResults, q: z.infer<typeof Query>) {
  /* A hold can only be bought where a ladder is actually open for this exact query:
     one for rise protection, one for drop protection. */
  const now = Math.floor(Date.now() / 1000);
  const products = await loadProducts();
  const openFor = (protects: "rise" | "drop") => {
    const asset = ASSETS.find(
      (a) =>
        a.enabled &&
        a.protects === protects &&
        a.fareQuery.origin === q.from &&
        a.fareQuery.destination === q.to &&
        a.fareQuery.departureDate === q.date &&
        a.fareQuery.cabin === q.cabin,
    );
    const open = asset ? products.find((p) => p.assetId === asset.id && onSale(p, now)) : undefined;
    return {
      asset,
      hold: open
        ? { productId: open.id, fare: open.spotAtCreation, expiryTs: open.expiryTs, market: open.rungs[0]?.market }
        : null,
    };
  };
  const rise = openFor("rise");
  const drop = openFor("drop");
  const asset = rise.asset;

  const { raw: _raw, ...body } = results;
  return NextResponse.json({
    ...body,
    mode: MODE,
    query: q,
    /** Volatility floor; the browser raises it to the route's measured value. */
    sigma: asset?.sigma ?? 0.75,
    hold: rise.hold,
    dropHold: drop.hold,
  });
}

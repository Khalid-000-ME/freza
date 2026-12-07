import { describe, expect, it } from "vitest";
import { parseInsights, parseOffers, scrub } from "@/lib/flights/serpapi.cjs";
import { holdEstimate } from "@/lib/flights/decide";

/* Field names as documented at serpapi.com/google-flights-api. */
const seg = (from: string, to: string, n: string) => ({
  departure_airport: { id: from, time: "2027-01-14 09:00" },
  arrival_airport: { id: to, time: "2027-01-14 12:00" },
  airline: "Test Air",
  flight_number: n,
});
const body = {
  search_metadata: { raw_html_file: "https://example.test/?api_key=SECRET" },
  best_flights: [{ flights: [seg("DEL", "BOM", "TA 1"), seg("BOM", "DXB", "TA 2")], layovers: [{ id: "BOM" }], price: 140, total_duration: 360 }],
  other_flights: [{ flights: [seg("DEL", "DXB", "TA 3")], price: 99, total_duration: 220 }, { flights: [], price: 10 }],
  price_insights: { price_level: "low", typical_price_range: [90, 150], price_history: [[1, 100], [2, 99], [3]] },
};

describe("fare parsing", () => {
  it("merges both lists, drops unusable rows and sorts by price", () => {
    const offers = parseOffers(body);
    expect(offers.map((o) => o.price)).toEqual([99, 140]);
    expect(offers[1]).toMatchObject({ stops: 1, via: ["BOM"] });
  });

  it("keeps only well-formed history points", () => {
    expect(parseInsights(body)?.history).toEqual([{ t: 1, price: 100 }, { t: 2, price: 99 }]);
    expect(parseInsights({})).toBeNull();
  });

  it("never lets the API key into stored evidence", () => {
    expect(scrub({ ...body, note: "key SECRET" }, "SECRET")).not.toContain("SECRET");
  });
});

describe("hold estimate", () => {
  const now = Date.parse("2026-12-07T00:00:00Z") / 1000;

  it("matches the published 14-day figure", () => {
    const e = holdEstimate(96, "2027-01-14", 0.35, [], now)!;
    expect(e.days).toBe(14);
    expect(e.feePct).toBeCloseTo(0.0341, 4);
    expect(e.breakEvenFare).toBeCloseTo(98.4, 6);
  });

  it("shortens for a near departure and refuses an imminent one", () => {
    expect(holdEstimate(96, "2026-12-12", 0.35, [], now)!.days).toBe(4);
    expect(holdEstimate(96, "2026-12-08", 0.35, [], now)).toBeNull();
  });
});

describe("hold estimate inputs", () => {
  const now = Date.parse("2026-12-07T00:00:00Z") / 1000;

  it("uses the route's measured swings when they exceed the floor", () => {
    const wild = Array.from({ length: 60 }, (_, i) => 100 * Math.exp(0.25 * Math.sin(i / 3)));
    const e = holdEstimate(96, "2027-01-14", 0.35, wild, now)!;
    expect(e.sigmaSource).toBe("measured");
    expect(e.sigma).toBeGreaterThan(0.35);
  });

  it("prices in the late climb and refuses holds too close to departure", () => {
    const far = holdEstimate(96, "2027-01-14", 0.75, [], now)!;
    const near = holdEstimate(96, "2026-12-16", 0.75, [], now)!;
    expect(far.expectedRise).toBe(0);
    expect(near.expectedRise).toBeGreaterThan(0.3);
    expect(near.tooSteep).toBe(true);
  });
});

describe("drop protection", () => {
  const now = Date.parse("2026-12-07T00:00:00Z") / 1000;

  it("pays as the fare falls, from the same engine", () => {
    const e = holdEstimate(230, "2027-01-14", 0.75, [], now, "drop")!;
    expect(e.protects).toBe("drop");
    expect(e.capFare).toBeCloseTo(172.5, 6);
    expect(e.breakEvenFare).toBeLessThan(230);
    expect(e.maxPayout).toBeCloseTo(57.5, 6);
  });

  it("is cheaper than rise protection once fares are expected to climb", () => {
    const rise = holdEstimate(230, "2027-01-06", 0.75, [], now, "rise")!;
    const drop = holdEstimate(230, "2027-01-06", 0.75, [], now, "drop")!;
    expect(rise.expectedRise).toBeGreaterThan(0);
    expect(drop.fee).toBeLessThan(rise.fee);
  });
});

describe("holdEstimate totalCost", () => {
  const now = Date.parse("2026-12-01T00:00:00Z") / 1000;
  it("a flat fare costs the fare plus the fee", () => {
    const e = holdEstimate(230, "2027-01-14", 0.75, [], now, "rise")!;
    const flat = e.totalCost.find((r) => r.move === 0)!;
    expect(flat.total).toBeCloseTo(230 + e.fee, 6);
  });
  it("a 30% rise is capped: you pay at most fare x 1.25 plus the fee, give or take half a step", () => {
    const e = holdEstimate(230, "2027-01-14", 0.75, [], now, "rise")!;
    const big = e.totalCost.find((r) => r.move === 0.3)!;
    expect(big.paid).toBeCloseTo(230 * 0.25, 6);
    expect(big.total).toBeLessThan(big.without);
  });
  it("drop protection pays back when the fare falls after booking", () => {
    const e = holdEstimate(230, "2027-01-14", 0.75, [], now, "drop")!;
    const fall = e.totalCost.find((r) => r.move === -0.15)!;
    expect(fall.paid).toBeGreaterThan(0);
    expect(fall.without).toBe(230);
  });
});

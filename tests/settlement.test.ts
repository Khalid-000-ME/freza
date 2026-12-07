import { describe, expect, it } from "vitest";
import { netPaid, settlementAction } from "@/lib/settlement.cjs";

const T = 1_800_000_000;
const p = (status = "open") => ({ expiryTs: T, status });
const r = (dt: number, price = 230) => ({ publishTime: T + dt, price });
const H = 3600;

describe("settlementAction", () => {
  it("waits until the window opens", () => {
    expect(settlementAction(p(), [], T - H - 1).action).toBe("wait");
  });
  it("asks for a reading inside the window before expiry", () => {
    expect(settlementAction(p(), [], T - H).action).toBe("attest");
  });
  it("waits for expiry once a reading exists", () => {
    expect(settlementAction(p(), [r(-600)], T - 60).action).toBe("wait");
  });
  it("settles on a reading exactly at either edge of the window", () => {
    expect(settlementAction(p(), [r(-H)], T).action).toBe("settle");
    expect(settlementAction(p(), [r(H)], T + H).action).toBe("settle");
  });
  it("ignores a reading one second outside the window", () => {
    expect(settlementAction(p(), [r(H + 1)], T + H + 1).action).toBe("wait");
  });
  it("settles on the reading closest to 12:00", () => {
    const a = settlementAction(p(), [r(-1800, 200), r(300, 240), r(H + 10, 999)], T + 400);
    expect(a.action).toBe("settle");
    expect(a.action === "settle" && a.reading.price).toBe(240);
  });
  it("keeps trying to record a reading until the window closes", () => {
    expect(settlementAction(p(), [], T + H).action).toBe("attest");
  });
  it("gives an operator until expiry + 24h, then refunds", () => {
    expect(settlementAction(p(), [], T + 24 * H - 1).action).toBe("wait");
    expect(settlementAction(p(), [], T + 24 * H).action).toBe("refund");
  });
  it("never turns a started refund back into a settlement", () => {
    expect(settlementAction(p("refunding"), [r(0)], T + 30 * H).action).toBe("refund");
  });
  it("is done once resolved or refunded", () => {
    expect(settlementAction(p("resolved"), [], T + 99 * H).action).toBe("done");
    expect(settlementAction(p("refunded"), [r(0)], T + 99 * H).action).toBe("done");
  });
  it("still settles a product marked expired by an earlier skipped pass", () => {
    expect(settlementAction(p("expired"), [r(0)], T + 2 * H).action).toBe("settle");
  });
});

describe("netPaid", () => {
  it("is what went in less what came back", () => {
    expect(netPaid([-3.1, -2, 1.5])).toBe(3.6);
  });
  it("is never negative", () => {
    expect(netPaid([-1, 4])).toBe(0);
  });
});

import { settlementReading, sourceOf } from "@/lib/settlement.cjs";

const manual = (site: string, price: number, dt = 0) => ({
  publishTime: T + dt,
  price,
  raw: JSON.stringify({ mode: "manual-operator-attestation", site, price }),
});
const google = (price: number, dt = 0) => ({ publishTime: T + dt, price, raw: JSON.stringify({ search_metadata: {}, price }) });

describe("settlementReading", () => {
  it("names a source from the signed evidence, not a label", () => {
    expect(sourceOf({ ...google(1), source: "made-up" } as never)).toBe("google-flights");
    expect(sourceOf(manual("Skyscanner", 1))).toBe("manual:skyscanner");
  });
  it("with one source, is that source's reading closest to 12:00", () => {
    const r = settlementReading(p(), [google(240, -1800), google(250, 60)])!;
    expect(r.price).toBe(250);
    expect(r.sources).toHaveLength(1);
  });
  it("takes the median across sources, so one wild source cannot move it", () => {
    const r = settlementReading(p(), [google(230), manual("skyscanner", 236), manual("kayak", 999)])!;
    expect(r.price).toBe(236);
    expect(r.sources.map((s) => s.source).sort()).toEqual(["google-flights", "manual:kayak", "manual:skyscanner"]);
  });
  it("averages the middle two when sources are even", () => {
    expect(settlementReading(p(), [google(230), manual("kayak", 240)])!.price).toBe(235);
  });
  it("counts two readings from one source once", () => {
    const r = settlementReading(p(), [google(230, -60), google(500, 3000), manual("kayak", 240)])!;
    expect(r.price).toBe(235);
  });
  it("reports how far sources disagree", () => {
    expect(settlementReading(p(), [google(200), manual("kayak", 220)])!.spread).toBeCloseTo(20 / 210, 6);
  });
});

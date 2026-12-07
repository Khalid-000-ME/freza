import { describe, expect, it } from "vitest";
import {
  bookingCurveDrift,
  horizonSigma,
  buildLadder,
  clampBps,
  digDown,
  digUp,
  digital,
  payout,
  payoutTable,
  realisedSigma,
  rungsPaid,
  seedPriceBps,
  settlementSide,
  strikeFor,
  toHuman,
  toRaw,
} from "@/lib/pricing";

const TOL = 1e-6;

describe("digital() — §5.6 unit checks", () => {
  const cases: Array<[number, number, number, number, number]> = [
    [100, 100, 0.5, 1.0, 0.40129367],
    [100, 90, 0.5, 1.0, 0.48433399],
    [100, 110, 0.5, 1.0, 0.32974393],
    [100, 100, 0.2, 0.019178, 0.49447544],
  ];
  for (const [S, K, sigma, T, expected] of cases) {
    it(`digUp(${S}, ${K}, ${sigma}, ${T}) = ${expected}`, () => {
      expect(digUp(S, K, sigma, T)).toBeCloseTo(expected, 6);
      expect(Math.abs(digUp(S, K, sigma, T) - expected)).toBeLessThan(TOL);
    });
  }

  /**
   * The PRD asks for dig_down == 1 - dig_up on every input. It holds to the
   * last bit nearly everywhere, but not quite in the deep tail: 1 - Phi(z)
   * cancels low bits as erf approaches 1, where Phi(-z) does not. We ship the
   * better-conditioned Phi(-z) and assert the identity to within a few ulps.
   */
  it("dig_down === 1 - dig_up, to within a few ulps, over a sweep", () => {
    for (const S of [1, 88, 100, 1500, 8000]) {
      for (const km of [0.5, 0.9, 0.99, 1, 1.01, 1.1, 2]) {
        for (const sigma of [0.05, 0.18, 0.35, 0.7, 1.5]) {
          for (const T of [1 / 365, 7 / 365, 14 / 365, 0.5, 1, 5]) {
            const K = S * km;
            const down = digDown(S, K, sigma, T);
            const complement = 1 - digUp(S, K, sigma, T);
            expect(Math.abs(down - complement)).toBeLessThanOrEqual(4 * Number.EPSILON);
          }
        }
      }
    }
  });

  it("the complement identity holds for the §5.6 vector strikes too", () => {
    const vectors: Array<[number, number, number, number]> = [
      [8000, 8200, 0.35, 14 / 365],
      [8000, 9800, 0.35, 14 / 365],
      [1500, 1477.5, 0.28, 14 / 365],
      [1500, 1297.5, 0.28, 14 / 365],
      [88, 87.56, 0.05, 14 / 365],
      [88, 84.92, 0.05, 14 / 365],
      [150, 177, 0.7, 7 / 365],
      [620, 674.25, 0.18, 14 / 365],
    ];
    for (const [S, K, sigma, T] of vectors) {
      const down = digDown(S, K, sigma, T);
      const up = digUp(S, K, sigma, T);
      expect(Math.abs(down - (1 - up))).toBeLessThanOrEqual(4 * Number.EPSILON);
      expect(down + up).toBeCloseTo(1, 15);
    }
  });

  it("T <= 0 collapses to the indicator, both directions", () => {
    expect(digital(110, 100, 0.3, 0, "up")).toBe(1);
    expect(digital(90, 100, 0.3, 0, "up")).toBe(0);
    expect(digital(90, 100, 0.3, 0, "down")).toBe(1);
    expect(digital(110, 100, 0.3, 0, "down")).toBe(0);
    expect(digital(110, 100, 0.3, -5, "up")).toBe(1);
  });

  it("is monotone in the strike", () => {
    let prev = 1;
    for (const K of [80, 90, 100, 110, 120]) {
      const d = digUp(100, K, 0.4, 0.5);
      expect(d).toBeLessThan(prev);
      prev = d;
    }
  });
});

describe("ladder — midpoint rule", () => {
  it("places strikes at (i + 0.5) steps, both directions", () => {
    expect(strikeFor(100, 0.05, 0, "up")).toBeCloseTo(102.5, 10);
    expect(strikeFor(100, 0.05, 1, "up")).toBeCloseTo(107.5, 10);
    expect(strikeFor(100, 0.05, 0, "down")).toBeCloseTo(97.5, 10);
    expect(strikeFor(100, 0.05, 3, "down")).toBeCloseTo(82.5, 10);
  });

  it("gives every rung the same notional", () => {
    const l = buildLadder({
      spot: 100,
      sigma: 0.3,
      days: 14,
      notional: 1000,
      cap: 0.2,
      rungCount: 5,
      direction: "up",
    });
    expect(l.rungNotional).toBeCloseTo(40, 10);
    for (const r of l.rungs) expect(r.rungNotional).toBe(l.rungNotional);
  });

  it("rejects bad inputs rather than quoting nonsense", () => {
    const base = {
      spot: 100,
      sigma: 0.3,
      days: 14,
      notional: 100,
      cap: 0.2,
      rungCount: 4,
      direction: "up" as const,
    };
    expect(() => buildLadder({ ...base, spot: 0 })).toThrow();
    expect(() => buildLadder({ ...base, sigma: 0 })).toThrow();
    expect(() => buildLadder({ ...base, notional: -1 })).toThrow();
    expect(() => buildLadder({ ...base, cap: 0 })).toThrow();
    expect(() => buildLadder({ ...base, cap: 1 })).toThrow();
    expect(() => buildLadder({ ...base, rungCount: 0 })).toThrow();
    expect(() => buildLadder({ ...base, rungCount: 2.5 })).toThrow();
    expect(() => buildLadder({ ...base, days: -1 })).toThrow();
  });
});

/** §5.6 — all five vectors, rung by rung. */
describe("§5.6 test vectors", () => {
  type Vec = {
    name: string;
    input: Parameters<typeof buildLadder>[0];
    rungNotional: number;
    rungs: Array<[number, number, number]>; // strike, digital, cost
    fair: number;
    loaded: number;
    quoted: number;
    pct: number;
  };

  const vectors: Vec[] = [
    {
      name: "PRIMARY fare DEL->DXB economy",
      input: { spot: 8000, sigma: 0.35, days: 14, notional: 8000, cap: 0.25, rungCount: 5, direction: "up" },
      rungNotional: 400,
      rungs: [
        [8200.0, 0.346604, 138.6417],
        [8600.0, 0.138004, 55.2015],
        [9000.0, 0.039838, 15.9353],
        [9400.0, 0.008494, 3.3977],
        [9800.0, 0.001373, 0.5491],
      ],
      fair: 213.7253,
      loaded: 267.1566,
      quoted: 272.4997,
      pct: 0.0341,
    },
    {
      name: "PRIMARY remittance USD/NGN",
      input: { spot: 1500, sigma: 0.28, days: 14, notional: 500, cap: 0.15, rungCount: 5, direction: "down" },
      rungNotional: 15,
      rungs: [
        [1477.5, 0.401994, 6.0299],
        [1432.5, 0.20833, 3.125],
        [1387.5, 0.081618, 1.2243],
        [1342.5, 0.022994, 0.3449],
        [1297.5, 0.004432, 0.0665],
      ],
      fair: 10.7905,
      loaded: 13.4881,
      quoted: 13.7579,
      pct: 0.0275,
    },
    {
      name: "PRIMARY remittance USD/INR 14d",
      input: { spot: 88, sigma: 0.05, days: 14, notional: 500, cap: 0.04, rungCount: 4, direction: "down" },
      rungNotional: 5,
      rungs: [
        [87.56, 0.306082, 1.5304],
        [86.68, 0.061961, 0.3098],
        [85.8, 0.004932, 0.0247],
        [84.92, 0.00014, 0.0007],
      ],
      fair: 1.8656,
      loaded: 2.332,
      quoted: 2.3786,
      pct: 0.0048,
    },
    {
      name: "SECONDARY SOL",
      input: { spot: 150, sigma: 0.7, days: 7, notional: 200, cap: 0.2, rungCount: 5, direction: "up" },
      rungNotional: 8,
      rungs: [
        [153, 0.400231, 3.2018],
        [159, 0.25799, 2.0639],
        [165, 0.151115, 1.2089],
        [171, 0.080739, 0.6459],
        [177, 0.039555, 0.3164],
      ],
      fair: 7.437,
      loaded: 9.2963,
      quoted: 9.4822,
      pct: 0.0474,
    },
    {
      name: "SECONDARY SPYx",
      input: { spot: 620, sigma: 0.18, days: 14, notional: 1000, cap: 0.1, rungCount: 4, direction: "up" },
      rungNotional: 25,
      rungs: [
        [627.75, 0.355686, 8.8922],
        [643.25, 0.144136, 3.6034],
        [658.75, 0.041163, 1.0291],
        [674.25, 0.008263, 0.2066],
      ],
      fair: 13.7312,
      loaded: 17.164,
      quoted: 17.5073,
      pct: 0.0175,
    },
  ];

  for (const v of vectors) {
    it(v.name, () => {
      const l = buildLadder(v.input);
      expect(l.rungNotional).toBeCloseTo(v.rungNotional, 6);
      expect(l.rungs).toHaveLength(v.rungs.length);
      v.rungs.forEach(([strike, dg, cost], i) => {
        expect(l.rungs[i].strike).toBeCloseTo(strike, 4);
        expect(Math.abs(l.rungs[i].digital - dg)).toBeLessThan(1e-6);
        expect(l.rungs[i].cost).toBeCloseTo(cost, 3);
      });
      expect(l.fairPremium).toBeCloseTo(v.fair, 3);
      expect(l.loadedPremium).toBeCloseTo(v.loaded, 3);
      expect(l.quotedPremium).toBeCloseTo(v.quoted, 3);
      expect(l.pctOfNotional).toBeCloseTo(v.pct, 4);
    });
  }

  it("USD/INR 30 days on $2,000 = 0.71%", () => {
    const l = buildLadder({
      spot: 88,
      sigma: 0.05,
      days: 30,
      notional: 2000,
      cap: 0.04,
      rungCount: 4,
      direction: "down",
    });
    expect(l.fairPremium).toBeCloseTo(11.1875, 3);
    expect(l.quotedPremium).toBeCloseTo(14.2641, 3);
    expect(l.pctOfNotional).toBeCloseTo(0.0071, 4);
  });
});

/** §5.5 — the comparison that silently inverts every payout if it's wrong. */
describe("settlementSide", () => {
  it("up: YES above the strike, NO at or below", () => {
    expect(settlementSide(101, 100, "up")).toBe("yes");
    expect(settlementSide(100, 100, "up")).toBe("no");
    expect(settlementSide(99, 100, "up")).toBe("no");
  });

  it("down: YES below the strike, NO at or above", () => {
    expect(settlementSide(99, 100, "down")).toBe("yes");
    expect(settlementSide(100, 100, "down")).toBe("no");
    expect(settlementSide(101, 100, "down")).toBe("no");
  });

  it("the two directions never agree on a strict move", () => {
    for (const s of [50, 99.999, 100.001, 150]) {
      expect(settlementSide(s, 100, "up")).not.toBe(settlementSide(s, 100, "down"));
    }
  });
});

describe("payout — up direction (fare)", () => {
  const l = buildLadder({
    spot: 8000,
    sigma: 0.35,
    days: 14,
    notional: 8000,
    cap: 0.25,
    rungCount: 5,
    direction: "up",
  });
  const strikes = l.rungs.map((r) => r.strike);

  // Moves land exactly on the strikes, so each row is the "under-pays by up to
  // one step" case: a tie at a strike resolves against the user (strict >).
  const rows: Array<[number, number, number]> = [
    // move, rungs paid, payout
    [0, 0, 0],
    [0.025, 0, 0],
    [0.075, 1, 400],
    [0.125, 2, 800],
    [0.175, 3, 1200],
    [0.225, 4, 1600],
    [0.375, 5, 2000], // above the cap: stops at 5 rungs
    [1.0, 5, 2000],
  ];

  for (const [move, paid, pay] of rows) {
    it(`fare +${(move * 100).toFixed(1)}% pays ${pay}`, () => {
      const S = 8000 * (1 + move);
      expect(rungsPaid(S, strikes, "up")).toBe(paid);
      expect(payout(S, strikes, l.rungNotional, "up")).toBeCloseTo(pay, 6);
    });
  }
});

/** §5.6 down-direction payout check: USD/INR, $500, cap 4%, 4 rungs, step 1%. */
describe("payout — down direction (remittance)", () => {
  const notional = 500;
  const l = buildLadder({
    spot: 88,
    sigma: 0.05,
    days: 14,
    notional,
    cap: 0.04,
    rungCount: 4,
    direction: "down",
  });
  const strikes = l.rungs.map((r) => r.strike);

  const rows: Array<[number, number, number, number, number]> = [
    // move, rungsPaid, payout, trueLoss, gap
    [0, 0, 0, 0, 0],
    [-0.005, 0, 0, 2.5, -2.5],
    [-0.015, 1, 5, 7.5, -2.5],
    [-0.025, 2, 10, 12.5, -2.5],
    [-0.035, 3, 15, 17.5, -2.5],
    [-0.06, 4, 20, 30, -10],
  ];

  for (const [move, paid, pay, trueLoss, gap] of rows) {
    it(`rate ${(move * 100).toFixed(1)}% pays ${pay} against a ${trueLoss} loss`, () => {
      const S = 88 * (1 + move);
      expect(rungsPaid(S, strikes, "down")).toBe(paid);
      const p = payout(S, strikes, l.rungNotional, "down");
      expect(p).toBeCloseTo(pay, 6);
      expect(p - notional * Math.abs(move)).toBeCloseTo(gap, 6);
    });
  }

  it("payoutTable never over-pays and never pays above the cap", () => {
    const table = payoutTable(l, notional);
    for (const row of table) {
      expect(row.gap).toBeLessThanOrEqual(1e-9);
      expect(row.payout).toBeLessThanOrEqual(notional * l.capPct + 1e-9);
      expect(row.movePct).toBeLessThanOrEqual(0); // down direction: adverse = falling
    }
  });

  it("an up-direction payoutTable moves the other way", () => {
    const up = buildLadder({
      spot: 100,
      sigma: 0.3,
      days: 14,
      notional: 1000,
      cap: 0.2,
      rungCount: 5,
      direction: "up",
    });
    for (const row of payoutTable(up, 1000)) {
      expect(row.movePct).toBeGreaterThanOrEqual(0);
      expect(row.gap).toBeLessThanOrEqual(1e-9);
    }
  });
});

describe("initialPriceBps clamping", () => {
  it("clamps to [100, 9900] at both bounds", () => {
    expect(clampBps(0)).toBe(100);
    expect(clampBps(-500)).toBe(100);
    expect(clampBps(99)).toBe(100);
    expect(clampBps(100)).toBe(100);
    expect(clampBps(5000)).toBe(5000);
    expect(clampBps(9900)).toBe(9900);
    expect(clampBps(9901)).toBe(9900);
    expect(clampBps(100000)).toBe(9900);
    expect(() => clampBps(NaN)).toThrow();
  });

  it("far rungs price under 1% and get clamped, not dropped", () => {
    // Fare rung 4: digital 0.001373 -> 17 bps loaded -> clamped to 100.
    expect(seedPriceBps(0.001373)).toBe(100);
    // A near-certain rung clamps at the top.
    expect(seedPriceBps(0.999)).toBe(9900);
    // A mid rung is untouched: 0.346604 * 1.25 = 0.43325 -> 4333 bps.
    expect(seedPriceBps(0.346604)).toBe(4333);
  });
});

describe("toRaw / toHuman", () => {
  it("round-trips", () => {
    for (const h of [0, 1, 5, 13.76, 272.4997, 0.000001, 99999.999999]) {
      expect(toHuman(toRaw(h))).toBeCloseTo(h, 6);
    }
  });

  it("5 USDC is 5_000_000 raw", () => {
    expect(toRaw(5)).toBe(5_000_000);
    expect(toRaw(0.000001)).toBe(1);
    expect(toHuman(5_000_000)).toBe(5);
  });

  it("does not round a fraction of a micro-unit up into money", () => {
    expect(toRaw(1.0000004)).toBe(1_000_000);
  });

  it("rejects non-finite input instead of silently producing NaN", () => {
    expect(() => toRaw(NaN)).toThrow();
    expect(() => toRaw(Infinity)).toThrow();
    expect(() => toHuman(NaN)).toThrow();
  });
});

describe("realisedSigma (§5.7)", () => {
  it("is floored at the configured value", () => {
    const flat = [100, 100, 100, 100, 100, 100];
    expect(realisedSigma(flat, 365, 0.25)).toBe(0.25);
  });

  it("exceeds the floor when the series is genuinely noisy", () => {
    const noisy = [100, 106, 99, 108, 95, 110, 93];
    expect(realisedSigma(noisy, 365, 0.05)).toBeGreaterThan(0.05);
  });

  it("falls back to the floor on too few or invalid observations", () => {
    expect(realisedSigma([100, 101], 365, 0.3)).toBe(0.3);
    expect(realisedSigma([100, 0, 101, 102], 365, 0.3)).toBe(0.3);
  });
});

describe("booking curve and measured volatility", () => {
  it("adds no expected rise to a window that ends three weeks or more out", () => {
    expect(bookingCurveDrift(80, 21)).toBe(0);
    expect(bookingCurveDrift(40, 26)).toBe(0);
  });

  it("expects the fare to roughly double over the last 21 days", () => {
    expect(Math.exp(bookingCurveDrift(21, 0))).toBeCloseTo(2, 1);
  });

  it("charges more for a hold that runs into the final weeks", () => {
    const base = { spot: 100, sigma: 0.75, days: 14, notional: 100, cap: 0.25, rungCount: 5, direction: "up" as const };
    const early = buildLadder({ ...base, drift: bookingCurveDrift(40, 26) });
    const late = buildLadder({ ...base, drift: bookingCurveDrift(15, 1) });
    expect(late.quotedPremium).toBeGreaterThan(early.quotedPremium * 1.5);
  });

  it("leaves the no-trend engine untouched when drift is zero", () => {
    expect(digital(100, 110, 0.5, 1, "up", 0)).toBe(digUp(100, 110, 0.5, 1));
  });

  it("measures volatility at the hold's horizon, not day to day", () => {
    /* A fare that spikes and snaps back the next day moves a lot daily but
       little over 14 days. */
    const spiky = Array.from({ length: 60 }, (_, i) => (i % 2 ? 130 : 100));
    const s = horizonSigma(spiky, 14)!;
    expect(s).toBeLessThan(0.05);
    expect(horizonSigma([100, 101, 102], 14)).toBeNull();
  });
});

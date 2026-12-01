#!/usr/bin/env python3
"""
Independent cross-check of the pricing engine.

This file deliberately shares NO code with lib/pricing-core.cjs: it re-derives
every §5.6 test vector from the formulas in the PRD, using Python's exact
`math.erf` rather than the Abramowitz-Stegun approximation the TypeScript uses.
If the two ever disagree beyond 1e-6, one of them is wrong.

    python3 scripts/verify-pricing.py
"""
import math
import sys

TOL = 1e-6


def phi(z: float) -> float:
    return 0.5 * (1.0 + math.erf(z / math.sqrt(2.0)))


def d2(S: float, K: float, sigma: float, T: float) -> float:
    return (math.log(S / K) - 0.5 * sigma * sigma * T) / (sigma * math.sqrt(T))


def digital(S, K, sigma, T, direction):
    if T <= 0:
        hit = S > K if direction == "up" else S < K
        return 1.0 if hit else 0.0
    z = d2(S, K, sigma, T)
    return phi(z) if direction == "up" else phi(-z)


def ladder(spot, sigma, days, notional, cap, n, direction, load_bps=2500, fee=0.02):
    T = days / 365.0
    step = cap / n
    rung_notional = notional * step
    rows, fair = [], 0.0
    for i in range(n):
        k = spot * (1 + step * (i + 0.5)) if direction == "up" else spot * (1 - step * (i + 0.5))
        dg = digital(spot, k, sigma, T, direction)
        cost = rung_notional * dg
        fair += cost
        rows.append((i, k, dg, cost))
    loaded = fair * (1 + load_bps / 10_000)
    quoted = loaded * (1 + fee)
    return rung_notional, rows, fair, loaded, quoted


failures = []


def check(label, actual, expected, tol=TOL):
    ok = abs(actual - expected) <= tol
    print(f"  {'ok  ' if ok else 'FAIL'} {label}: {actual:.8f} (expected {expected:.8f})")
    if not ok:
        failures.append(label)


print("digital() unit checks")
for S, K, sig, T, exp in [
    (100, 100, 0.5, 1.0, 0.40129367),
    (100, 90, 0.5, 1.0, 0.48433399),
    (100, 110, 0.5, 1.0, 0.32974393),
    (100, 100, 0.2, 0.019178, 0.49447544),
]:
    check(f"digUp({S},{K},{sig},{T})", digital(S, K, sig, T, "up"), exp)
    check(
        f"digDown == 1-digUp ({S},{K})",
        digital(S, K, sig, T, "down"),
        1 - digital(S, K, sig, T, "up"),
        1e-15,
    )

VECTORS = [
    ("fare DEL->DXB economy", (8000, 0.35, 14, 8000, 0.25, 5, "up"), 400.0, 213.7253, 272.4997, 0.0341),
    ("remittance USD/NGN", (1500, 0.28, 14, 500, 0.15, 5, "down"), 15.0, 10.7905, 13.7579, 0.0275),
    ("remittance USD/INR 14d", (88.0, 0.05, 14, 500, 0.04, 4, "down"), 5.0, 1.8656, 2.3786, 0.0048),
    ("remittance USD/INR 30d", (88.0, 0.05, 30, 2000, 0.04, 4, "down"), 20.0, 11.1875, 14.2641, 0.0071),
    ("SOL", (150, 0.70, 7, 200, 0.20, 5, "up"), 8.0, 7.4370, 9.4822, 0.0474),
    ("SPYx", (620, 0.18, 14, 1000, 0.10, 4, "up"), 25.0, 13.7312, 17.5073, 0.0175),
]

for name, args, rn_exp, fair_exp, quoted_exp, pct_exp in VECTORS:
    print(f"\n{name}")
    rn, rows, fair, loaded, quoted = ladder(*args)
    notional = args[3]
    for i, k, dg, cost in rows:
        print(f"    rung {i}: K={k:.4f} digital={dg:.6f} cost={cost:.4f}")
    check("rungNotional", rn, rn_exp, 1e-9)
    check("fair premium", fair, fair_exp, 5e-4)
    check("quoted premium", quoted, quoted_exp, 5e-4)
    check("pct of notional", quoted / notional, pct_exp, 5e-5)

print("\ndown-direction payout table (USD/INR, $500, cap 4%, 4 rungs)")
spot, cap, n, notional = 88.0, 0.04, 4, 500
step = cap / n
strikes = [spot * (1 - step * (i + 0.5)) for i in range(n)]
rung_notional = notional * step
for move, paid_exp, pay_exp, loss_exp in [
    (0.0, 0, 0.0, 0.0),
    (-0.005, 0, 0.0, 2.5),
    (-0.015, 1, 5.0, 7.5),
    (-0.025, 2, 10.0, 12.5),
    (-0.035, 3, 15.0, 17.5),
    (-0.060, 4, 20.0, 30.0),
]:
    st = spot * (1 + move)
    paid = sum(1 for k in strikes if st < k)
    pay = paid * rung_notional
    loss = notional * abs(move)
    print(f"    move {move * 100:+.1f}%: paid={paid} payout={pay:.2f} loss={loss:.2f} gap={pay - loss:+.2f}")
    if (paid, round(pay, 6), round(loss, 6)) != (paid_exp, pay_exp, loss_exp):
        failures.append(f"payout row {move}")

print()
if failures:
    print(f"{len(failures)} FAILURE(S): {failures}")
    sys.exit(1)
print("all pricing vectors reproduce. Run `npm test` for the TypeScript side.")

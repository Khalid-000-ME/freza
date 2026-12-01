<img src="public/logo.svg" alt="Freza" width="44" />

# Freza

**Freeze flight rates before they go up, buy the whole on your wish**

Freza freezes a price you have not paid yet — a flight fare, or the amount your family receives
when you send money home — for a small fee, and pays you the difference if it moves against you.
Each lock is a ladder of [pm-AMM](https://pm-amm-devnet.vercel.app) binary markets on Solana, one
market per step of the move. Currency and crypto locks settle from CoinGecko's published rate;
fares settle from a signed observation whose raw evidence is published, because no oracle covers
one route on one date.

---

## Run it

| | |
|---|---|
| Cluster | Solana **devnet** (play money, no real value) |
| pm-AMM program | [`GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y`](https://solscan.io/account/GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y?cluster=devnet) |
| Collateral | mUSDC [`3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ`](https://solscan.io/account/3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ?cluster=devnet) (6 dp) |
| Wallet needed | none — a burner is created in the browser and funded from the pm-AMM faucet |
| Settlement log | [`data/resolution-log.json`](data/resolution-log.json), served at `/api/resolution-log` |
| A claim, paid out | [4.935306 YES burned for 4.935306 mUSDC](https://solscan.io/tx/45XYXC4wDparKGa7RXdxTZV5NjFa3fkf8QHzjUWYty5Y2iP18HZ9zWcr74K9KXfVZRJVb6D7rC2mxewpgAgCgzqv?cluster=devnet) |
| A ladder bought on devnet | five transactions, one per rung — [1](https://solscan.io/tx/KFUPHUFkj6J6yLC3nYWMmomPek5ujqaTUNxvhrb1rVTW4L9m4Bi176jJuHm7nwBNJNL6eYxGEdU9GtZ6UuMej6o?cluster=devnet) · [2](https://solscan.io/tx/wqpCeADwU5vM9MZmt3AzAP9qPgFQZaWxHCcRuuHk9G5UXGRJEsCPi9XnCtbfeYiJHro2MPjK4JdvWwizuCHGQ1L?cluster=devnet) · [3](https://solscan.io/tx/5pXyxBox2vDryGDGy3hcEow442aU2HUutNxLW71Kv7hPjXhb9aKWzw22eeTHcFTUQrKrPbykbfKUxhn4cJTAu96N?cluster=devnet) · [4](https://solscan.io/tx/63DL23BPzVceYNz5Av3K2KKmtoyzS8RFut7bkaSyEeTVLa1vv4pPcAbyv2TbEja8gPHpRG1w49DGH29BV8Bhk42r?cluster=devnet) · [5](https://solscan.io/tx/3vknCdX4u7xnQpK6MqMbe9jua2eToBbEXFJDDJUS2afvqYW68wfrpR4jHdcVef47xVht8LK5uXapgEUsqW6srGyE?cluster=devnet) |

```bash
cp .env.example .env.local        # set PYTH_HERMES_API_KEY (PYTH_API_KEY also works)
npm install                       # Node >= 20
npm test                          # 65 unit tests
npm run dev                       # http://localhost:3000
```

Every market address and transaction signature Freza renders links to Solscan on the right
cluster, truncated with a copy button — [`components/Hash.tsx`](components/Hash.tsx).

## What it costs to freeze a price

Computed by [`lib/pricing-core.cjs`](lib/pricing-core.cjs), the same file the keeper and the tests
use. Reproduce any row with `python3 scripts/verify-pricing.py`.

| Underlying | Pays if the price | Term | Premium |
|---|---|---|---|
| Delhi → Dubai economy fare | rises | 14 d | **3.41%** |
| Delhi → Dubai economy fare | rises | 7 d | 2.35% |
| Naira your family receives (USD/NGN) | falls | 14 d | **2.75%** |
| Lira your family receives (USD/TRY) | falls | 14 d | 1.45% |
| Rupees your family receives (USD/INR) | falls | 14 d | 0.48% |
| SOL | rises | 1 d | 1.77% |

A cap is only worth selling if it is in proportion to what the price can do in the time. Freza
checks that before creating a product: SOL at σ 0.70 moves 0.26% at one sigma over seven minutes,
so a 20% cap there would sit 78 sigma away and the lock could never pay. `suggestCap` picks three
sigma, and the keeper warns rather than quietly shipping a worthless ladder.

## What a ladder costs to run

Measured on devnet with `node keeper/measure-cu.cjs`, which seeds probe markets across the
price range a real fare ladder uses and simulates each rung with the full compute budget.

| | |
|---|---|
| Compute per swap | 567,431 CU at 43% on the curve, rising to 733,304 CU at the 1% tail |
| Compute for a 5-rung ladder | ~3.34M CU — so **one rung per transaction**, not one transaction for the ladder |
| Transaction size | 660 bytes per rung against a 1232-byte limit, so size never binds first |
| Market creation | ~0.04 SOL per rung, ~0.2 SOL for a five-rung ladder |
| Cover delivered | a 10-token target against a 60 mUSDC pool paid 4.4209 mUSDC and landed 9.6527 tokens |

A lock's payout is its token count — each YES pays 1 mUSDC if that rung hits — so a rung is
priced off the curve and `minOutput` sits a measured 12% below the target. `/positions` then
reads the real balances, so what you hold is never inferred from what you were quoted.

## Every path has run on devnet

| Path | Evidence |
|---|---|
| Create a ladder | 5 markets per product, ~0.04 SOL each |
| Buy a lock | one transaction per rung, all confirmed |
| Positions from on-chain balances | YES held on every rung after a buy |
| Settle, direction-aware | an `up` and a `down` product both settled through `keeper/resolve.cjs` |
| Refuse to settle | an expired product was skipped on the staleness guard, logged, and left for the next pass |
| Claim | 4.935306 YES burned for exactly 4.935306 mUSDC |

`npm run prove-claim` reproduces the last row deterministically: one market, buy, resolve, claim,
asserting that one YES pays one mUSDC.

## Track qualification

**Solana Foundation — Perps and Prediction Markets** (main track), and the **PREDICT pm-AMM
sponsor bounty**.

| Requirement | How Freza satisfies it | Evidence |
|---|---|---|
| Built on pm-AMM | Every lock is 4–5 pm-AMM binary markets; the app creates, prices, buys, resolves and claims them | [`keeper/create-products.cjs`](keeper/create-products.cjs), [`lib/buy.cjs`](lib/buy.cjs), [`keeper/resolve.cjs`](keeper/resolve.cjs) |
| Uses the pm-AMM SDK as intended | `send.createMarket`, `ix.swap`, `send.resolveMarket`, `send.claimWinnings`, and `@pm-amm/sdk/math` for curve prices | [`lib/pmamm.ts`](lib/pmamm.ts) |
| Respects the 2% fee and the raw/human unit split | `toRaw`/`toHuman` at every boundary; `minOutput` sized off `0.98 × amountIn` | [`lib/pmamm.ts`](lib/pmamm.ts), [`lib/pricing-core.cjs`](lib/pricing-core.cjs) |
| A prediction-market primitive, not a trading UI | No order book, no charts, no probabilities on the product surface — one price, one fee, one padlock | [`components/LockFlow.tsx`](components/LockFlow.tsx) |
| Devnet only, no mainnet risk | Import-time guard throws if the RPC URL is not devnet | [`config/runtime.cjs`](config/runtime.cjs) |
| Usable by a judge in under two minutes | Browser burner wallet, auto-funded from the faucet, no extension and no seed phrase | [`lib/burner.ts`](lib/burner.ts) |
| Verifiable on chain | Every market, mint and signature links to Solscan; every settlement is published with the observation behind it | [`components/Hash.tsx`](components/Hash.tsx), [`app/api/resolution-log/route.ts`](app/api/resolution-log/route.ts) |
| Open source | MIT | [`LICENSE`](LICENSE) |

---

## Architecture

<img src="docs/architecture.svg" alt="Freza architecture" width="100%" />

### The buy, end to end

```mermaid
sequenceDiagram
  participant U as User
  participant A as Next.js app
  participant S as PriceSource
  participant P as pm-AMM program
  U->>A: amount, term
  A->>S: getSpot()
  S-->>A: price, confidence, publish time
  A->>P: read each rung's reserves
  A-->>U: premium, payout table, cap
  U->>P: one tx, one swap per rung
  P-->>U: YES tokens = the lock
```

### Settlement

```mermaid
flowchart LR
  K[Keeper every 15 min] --> G{Observation good?}
  G -- confidence too wide --> SK[Skip, log, retry]
  G -- stale print --> SK
  G -- hash or signature mismatch --> SK
  G -- yes --> D{Direction}
  D -- up --> U["YES if price > strike"]
  D -- down --> W["YES if price < strike"]
  U --> R[resolveMarket per rung]
  W --> R
  R --> L[resolution-log.json]
```

### A lock's life

```mermaid
stateDiagram-v2
  [*] --> Open: keeper creates the ladder
  Open --> Open: user buys YES per rung
  Open --> Unlocked: user sells back early
  Open --> Expired: term ends
  Expired --> Resolved: observation passes the guards
  Resolved --> Claimed: user burns winning rungs
  Claimed --> [*]
  Unlocked --> [*]
```

## How a lock is built

With cap `c` and `n` steps, each step covers `notional × c/n`, and the strikes sit at the
**midpoint** of each step:

```
step         = cap / n
rungNotional = notional · step

up:    strike[i] = S · (1 + step·(i + 0.5))    digital = P(S_T > K) = Φ(d2)
down:  strike[i] = S · (1 − step·(i + 0.5))    digital = P(S_T < K) = Φ(−d2)

d2     = ( ln(S/K) − 0.5·σ²·T ) / ( σ·√T )
fair   = Σ rungNotional · digital[i]
quoted = fair · (1 + load) · (1 + pm-AMM fee)
```

The `+ 0.5` is what makes the ladder an unbiased replication of the loss; strikes at the step edges
overpay by half a step, and the buyer funds that.

**Why a curve is the right venue.** Hegic can sell a BTC call because a liquid BTC options pool
exists. No pool exists, or ever will, for a Delhi–Dubai economy fare on 14 January, or for a
two-week lira forward of $500. A pm-AMM curve seeds either market instantly at a fair price, and
that is what lets Freza quote a lock on a price nobody is making a market in.

**Two directions, one comparison.** A fare lock pays when the price rises; a remittance lock pays
when the amount delivered falls. Those are opposite comparisons at settlement, so the comparison
lives in exactly one function — `settlementSide` in
[`lib/pricing-core.cjs`](lib/pricing-core.cjs) — unit-tested in isolation in both directions, with
the same rule re-implemented and re-tested on chain as `settlement_is_yes` for the Phase 2
program. A settlement price landing exactly on a strike is a tie, and resolves against the buyer.

## How settlement works, and what a lock pays

| Source | Covers | Mechanism |
|---|---|---|
| **CoinGecko** | FX, crypto | A public API read over HTTPS. Fiat rates come from `/exchange_rates` via the BTC cross, which avoids the peg basis you inherit by proxying USD with a stablecoin. It is an API, not an oracle, so these settle trusted-operator and every observation is logged. [`lib/sources/coingecko.cjs`](lib/sources/coingecko.cjs) |
| **Pyth** | FX, crypto, equities — *supported, preferred, not currently active* | A public feed anyone can read at the same second. The integration is complete and selected per asset in [`config/assets.cjs`](config/assets.cjs); it switches on as soon as a key entitled to the feeds is supplied. [`lib/sources/pyth.ts`](lib/sources/pyth.ts) |
| **Attested** | flight fares | The keeper pins the exact query, archives the raw upstream response, publishes its sha256 and signs price + timestamp + query. Anyone can re-run the query and check the hash. This is a trusted operator rather than a trustless oracle; productionising it takes a multi-source median and a dispute window. [`lib/sources/attested.ts`](lib/sources/attested.ts) |

The keeper **refuses to settle** on a bad observation — a confidence interval wider than 0.5% of
the price, a print more than 120 seconds from expiry, or an archive whose hash or signature does
not verify. It logs the reason, skips, and retries on the next pass. A public API publishes no
confidence interval, so that particular guard cannot apply to CoinGecko-sourced products; the
staleness guard does, and the source is badged in the UI so the difference is visible.

A lock pays **in steps of `cap/n`** and **stops at the cap**: between steps it under-pays by up to
one step, and nothing beyond the cap is covered. That table is rendered on the buy screen before
anyone pays, from the same engine that priced the lock
([`components/PayoutDisclosure.tsx`](components/PayoutDisclosure.tsx)). The premium is the maximum
loss — no leverage, no margin call. Freza pays cash; it does not hold a seat or book the flight.

## Repo map

```
app/
  page.tsx                  landing
  lock/                     chooser, then a three-step flow per product
  positions/                locks reconstructed from on-chain YES balances
  how-it-works/             the mechanism, both directions, the settlement split
  stats/                    traction, team wallets separated
  api/                      products · price · quote · positions · stats · evidence · resolution-log
  opengraph-image.tsx       social card, real type via next/og
components/                 LockFlow · BuyPanel · PayoutDisclosure · Hash · Navbar · …
lib/
  pricing-core.cjs          the pricing engine — pure, shared by app, keeper and tests
  quote.ts                  live curve prices, premium cap, payout table
  buy.cjs                   one swap per rung, compute budget, ATAs, two-tx fallback
  pmamm.ts                  SDK wrapper: toRaw/toHuman, marketPrice, sizeMinOut
  sources/                  PriceSource · Pyth · attested (+ fare-v1 adapter) · simulated
  canonical.cjs             attestation canonicalisation and signature verification
  burner.ts                 browser burner wallet, from the pm-AMM kit
keeper/
  create-products.cjs       one shared ladder per (asset, term)
  attest.cjs                fare observations, signed and archived
  resolve.cjs               direction-aware settlement with the refuse-to-settle guards
  index-traction.cjs        /stats, team wallets subtracted
  demo.cjs                  create → buy → resolve → claim in one run
config/assets.cjs           every underlying, one row each
programs/price_lock/        Phase 2 Anchor program
docs/architecture.svg       the diagram above
```

**The protocol is the product; each underlying is a config row.** Adding an asset means adding a
row to [`config/assets.cjs`](config/assets.cjs) — never touching the pricing engine or the buy
flow.

## Testing

```bash
npm test                          # 65 unit tests, no network
python3 scripts/verify-pricing.py # independent cross-check, exact erf in Python
npm run test:devnet               # opt-in: real devnet transactions (~0.2 SOL per ladder)
```

The unit suite covers the digital-price vectors to 1e-6, the ladder in both directions, the
settlement-side comparison in isolation, the payout table row by row, `initialPriceBps` clamping at
both bounds, the 6-decimal unit round-trip, the refuse-to-settle guards, and attestation tampering
— including a re-hashed forgery that only the signature check catches.

## Prior art

Price locking is not new, and it is worth being precise about what is.

| Who | What they do | How Freza differs |
|---|---|---|
| **Hopper** Price Freeze | A deposit holds a fare and they cover the rise. 100M travellers | Off-chain, travel only, their balance sheet. They hold the seat; Freza pays cash |
| Airline fare holds | Hold a fare 24–72h for a fee | Hours, not weeks, and only on their own inventory |
| **Wise** | Locks FX free for 2–48h, refuses the most volatile pairs | Weeks to months, and aimed at the pairs Wise refuses |
| FX forwards | Lock a rate — specialist brokers, property completions | Retail-accessible, no broker relationship |
| **Hegic** and options pools | Sell calls where a liquid pool already exists | A curve needs no pool, so Freza can quote one route on one date |
| **Roster Finance** | Capped-loss options on tokenized stocks on Solana | Adjacent to Freza's equity row; credit to them |

What is new here is building the lock from a ladder of curve-seeded binary markets, which quotes
locks on prices no options market will ever cover.

## License

MIT — see [`LICENSE`](LICENSE).

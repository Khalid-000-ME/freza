<p align="center">
  <img src="docs/hero.jpg" alt="Freza: Freeze the fare. Book when you're ready. Get paid if it moved. Built on Solana." width="100%" />
</p>

<h1 align="center">Freza</h1>

<p align="center">
  <b>Freeze a flight fare. Book when you're ready. Get paid if it moved.</b><br/>
  A fare freeze for any flight, built from pm-AMM prediction markets on Solana.
</p>

<p align="center">
  <a href="https://freza.luffyy.tech"><b>freza.luffyy.tech</b></a> ·
  <a href="https://freza.luffyy.tech/pitch">Pitch deck</a> ·
  <a href="https://freza.luffyy.tech/deck">Technical deck</a> ·
  <a href="https://freza.luffyy.tech/how-it-works">How it works</a> ·
  <a href="#on-chain-proof">On-chain proof</a>
</p>

---

## Contents

1. [The problem](#the-problem)
2. [What Freza does](#what-freza-does)
3. [Try it](#try-it)
4. [Architecture](#architecture)
5. [Freeze, book, settle: the sequence](#freeze-book-settle-the-sequence)
6. [Why pm-AMM](#why-pm-amm)
7. [Why Solana](#why-solana)
8. [How it works, in depth](#how-it-works-in-depth)
9. [pm-AMM, end to end](#pm-amm-end-to-end)
10. [On-chain proof](#on-chain-proof)
11. [Run it yourself](#run-it-yourself)
12. [Run the keeper](#run-the-keeper)
13. [API](#api)
14. [Repo map](#repo-map)
15. [Testing](#testing)
16. [Prior art](#prior-art)
17. [Roadmap](#roadmap)
18. [License](#license)

---

## The problem

You find a fare. You wait a few days for leave to be approved, a visa, or a yes from friends. When you
come back, it's gone.

Freza records the cheapest Google Flights fare for a fixed flight every day. On **New York → Los
Angeles for 28 December**, the same seat ranged from **$215 to $389** in two months, moved **49% in a
single day**, and rose **51% over one 14-day window**.

Every traveller is forced into a bet they never asked for:

| Wait to decide | Book right away |
|---|---|
| The fare climbs while your plans firm up. **You pay the rise.** | You commit early, then watch the fare drop. **You overpaid**, and a cheap ticket can't be changed. |

What exists today is short, narrow and closed:

| | Airline fare hold | Travel-app price freeze | **Freza** |
|---|---|---|---|
| How long | 1–3 days | set by the app | **14 days** |
| Which airlines | one | inside one app | **any** |
| Paid out | n/a | capped by the app's terms | **the moment you book** |
| Already booked and it drops? | nothing | nothing | **drop cover** |
| Who backs it | the airline | one company's balance sheet | **open markets on chain** |
| Can you see the pricing? | no | no | **yes, every pool is public** |

## What Freza does

**Freeze.** Pick a flight, choose seats, and see the fee and the exact payout at every fare before you
pay. About 7% of the fare freezes it for 14 days.

**Book and get paid on the spot.** When you're ready, book from *My holds*. In one Solana transaction
your cover goes to the Freza desk and the desk pays you its market value in USDC. Your ticket shows
exactly what the freeze saved you.

**Both sides of every route.** Someone who hasn't booked fears a rise; someone who has booked fears a
drop. Freza sells both on the same fare reading, so travellers largely fund each other.

A worked example, priced live by the code that sells it:

| London → New York at $400, frozen for $27.40 | | | | | |
|---|---|---|---|---|---|
| Fare after two weeks | $400 | $420 | $440 | $480 | $520 |
| You get back | $0 | **$20** | **$40** | **$80** | **$100** |

| Route on sale | Fare | 14-day freeze | Rise cover | Drop cover |
|---|---|---|---|---|
| London → New York, economy, 4 Feb 2027 | $400 | $27.40 (6.85%) | ✓ | ✓ |
| Singapore → Tokyo, economy, 4 Feb 2027 | $275 | $18.84 (6.85%) | ✓ | ✓ |

## Try it

| | |
|---|---|
| App | **[freza.luffyy.tech](https://freza.luffyy.tech)** |
| Wallet | none to install: a wallet is created and funded in the browser |
| Flow | Search → Freeze → My holds → Book & get paid → Ticket |
| Decks | [`/pitch`](https://freza.luffyy.tech/pitch) and [`/deck`](https://freza.luffyy.tech/deck): ← → to move, F for full screen |
| Diagrams | [`/architecture`](https://freza.luffyy.tech/architecture) |
| Network | Solana · pm-AMM program [`GV1FMG…N16y`](https://solscan.io/account/GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y?cluster=devnet) |
| Collateral | pm-AMM's USDC (mUSDC) [`3WQ8hC…MEWZ`](https://solscan.io/account/3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ?cluster=devnet) |

## Architecture

<p align="center"><img src="docs/architecture.png" alt="Freza architecture" width="100%" /></p>

| Part | What it does | Where |
|---|---|---|
| **Traveller · browser** | Search, freeze, My holds, book, tickets. A burner wallet signs every swap; the buy planner splits a freeze into one transaction per step. | [`app/`](app/), [`components/`](components/), [`lib/useBurnerWallet.ts`](lib/useBurnerWallet.ts), [`lib/buy.cjs`](lib/buy.cjs) |
| **Pricing engine** | One file prices everything: quotes, the seed price of every market, the desk's payout and the rebalancer's targets. The browser, the server, the keeper and the tests all run it. | [`lib/pricing-core.cjs`](lib/pricing-core.cjs) |
| **Quote** | Fee, payout table and the 15% guard. | [`lib/quote.ts`](lib/quote.ts), [`app/api/quote`](app/api/quote) |
| **Desk** | Buys a traveller's cover at booking and pays in the same transaction, within limits that scale with its reserve. | [`lib/desk.ts`](lib/desk.ts), [`lib/deskLedger.ts`](lib/deskLedger.ts), [`app/api/book`](app/api/book/route.ts) |
| **Rebalancer** | Brings every step back to fair value, hourly, on a budget. | [`lib/rebalance.ts`](lib/rebalance.ts), [`keeper/rebalance.cjs`](keeper/rebalance.cjs) |
| **Keeper** | Opens routes, signs fare readings, settles, claims and refunds. | [`keeper/`](keeper/) |
| **Solana · pm-AMM** | Five binary markets per freeze, one per step; each winning YES pays 1 USDC. | [`lib/pmamm.ts`](lib/pmamm.ts) |
| **Fare sources** | Google Flights, one live search per route per day, plus a daily fare record. | [`lib/sources/`](lib/sources/), [`lib/fareHistory.cjs`](lib/fareHistory.cjs) |
| **Settlement** | A 12:00 UTC reading, fingerprinted and signed, median across sources, refund if none. | [`lib/settlement.cjs`](lib/settlement.cjs), [`lib/canonical.cjs`](lib/canonical.cjs) |

## Freeze, book, settle: the sequence

<p align="center"><img src="docs/sequence.png" alt="Freeze, book, settle sequence" width="100%" /></p>

1. **Quote.** The traveller asks for a route and seats; the server prices five steps and returns the fee
   and the payout table.
2. **Freeze.** The browser wallet sends five swaps, USDC → YES, one per step. The YES tokens *are* the
   cover; My holds reads them straight from the wallet.
3. **Book.** The server builds the desk's offer (an unsigned transaction and a nonce) and records it.
   The traveller signs it.
4. **Check and co-sign.** The server checks the signed message is exactly the offer it made, adds the
   desk's signature and sends it.
5. **Paid in one transaction.** The YES cover moves to the desk and the USDC payout moves to the
   traveller, atomically.
6. **Settle.** At 12:00 UTC on the last day the keeper calls `resolveMarket` on all five markets from
   the signed fare reading.
7. **Claim.** Every winning YES is burned for 1 USDC with `claimWinnings`.

## Why pm-AMM

A fare freeze needs four things from its market. Only one design has all four.

| | No counterparty needed | Fixed payout, quoted up front | Liquidity deepens toward expiry | Pool cost spread evenly to expiry |
|---|:---:|:---:|:---:|:---:|
| Order book | | ● | | |
| Parimutuel | ● | | | ● |
| LMSR | ● | ● | | |
| Constant product | ● | ● | | |
| **pm-AMM** | **●** | **●** | **●** | **●** |

- **Order book:** nobody makes markets in one route, one date, one cabin. The book would be empty.
- **Parimutuel:** the payout is unknown until the pool closes, so a traveller can't be shown what
  they'll get.
- **LMSR:** blind to time; liquidity is the same on day one and in the last hour.
- **Constant product:** built for assets, not outcomes; losses to the pool spike near expiry.
- **pm-AMM:** seeded at our model's price, quotes from reserves alone, concentrates liquidity as expiry
  nears, and spreads the pool's loss evenly over the market's life (uniform loss-versus-rebalancing).

```
(y − x)·Φ(z) + L√(T−t)·φ(z) − y = 0        z = (y − x) / L√(T−t)        price of YES = Φ(z)
```

## Why Solana

| | |
|---|---|
| **733k compute units** | Each swap solves pm-AMM's invariant on chain, Φ, φ and a square root included, about 150 times a plain token transfer, for a fraction of a cent. |
| **5 transactions** | One per step, confirmed in seconds. Freezing feels like a normal purchase. |
| **1 transaction** | At booking, cover goes to the desk and USDC comes back to the traveller atomically. No "we'll pay you later". |
| **0 wallets to install** | A wallet is created in the browser. Travellers only ever see their fare. |

## How it works, in depth

### A freeze is five binary markets

Each step asks one question: *does the fare finish above this level?* The levels sit at the middle of
each 5% band, **2.5, 7.5, 12.5, 17.5 and 22.5% above the frozen fare**, and each step pays 5% of the
fare. So on average the ladder pays exactly the rise you suffered, up to 25%. Drop cover is the mirror
ladder below the fare.

| London → New York at $400 | Step 1 | Step 2 | Step 3 | Step 4 | Step 5 |
|---|---|---|---|---|---|
| Rise cover pays if the fare finishes at or above | $410 | $430 | $450 | $470 | $490 |
| Drop cover pays if the fare finishes at or below | $390 | $370 | $350 | $330 | $310 |

### Pricing from how fares really move

Each step is a digital option:

```
P(fare ≥ K) = Φ(d₂)        d₂ = [ln(S/K) + μ − σ²T/2] / σ√T
```

- **σ is measured** per route, from real 14-day fare moves in Google Flights price histories, with a
  75% yearly floor.
- **μ is the booking curve.** Fares are flat until about three weeks out, then climb at the 21-, 14-,
  7- and 3-day fences. Any part of a hold inside that window is priced with the climb
  (`bookingCurveDrift` in [`lib/pricing-core.cjs`](lib/pricing-core.cjs)).
- **Backtested.** [`scripts/backtest-holds.cjs`](scripts/backtest-holds.cjs) replays every past 14-day
  hold on saved histories. On New York → Los Angeles a naive 35% volatility paid out 1.53× its fees;
  the measured 73% brings that to 0.78×.
- **Loaded and guarded.** The traveller pays fair value plus a 25% load and the pool's 2% fee. A freeze
  whose fee would pass 15% of the fare is never sold.
- **Cross-checked.** [`scripts/verify-pricing.py`](scripts/verify-pricing.py) recomputes the pricing
  vectors independently in Python.

### Buying on chain

A pm-AMM swap solves the invariant on chain. [`lib/buy.cjs`](lib/buy.cjs) plans a freeze by measured
compute and size: one transaction per step, each with its own compute budget, associated token accounts
and fee-aware slippage.

| Measured | |
|---|---|
| Compute per swap | 567,431 CU near 43% on the curve · 733,304 CU at the 1% tail |
| Compute budget per transaction | 1,400,000 CU |
| Size per step | 660 bytes of 1,232 |
| Opening a route | about 0.2 SOL per five-market ladder |

Measure it yourself with `npm run measure-cu`.

### The desk: paid at booking

Booking cashes the freeze out ([`app/api/book`](app/api/book/route.ts),
[`app/api/book/send`](app/api/book/send/route.ts)).

- **Price.** Each step at its market value today: the chance it still pays at expiry given today's real
  fare, the route's volatility and the days left, less the desk's 30% cut ([`lib/desk.ts`](lib/desk.ts)).
- **Measured margin.** [`scripts/measure-desk-margin.cjs`](scripts/measure-desk-margin.cjs) replays every
  hold on real histories, booked on each day the fare had risen. On the routes on sale the desk breaks
  even at a 21% cut; 30% leaves a buffer.
- **Signed by the traveller, sent by the server.** `POST /api/book` returns an unsigned transaction and
  a nonce and records the offer. The traveller signs it in the browser. `POST /api/book/send` checks the
  message is exactly that offer, adds the desk's signature, sends, confirms and marks it sent.
- **Ledger.** Every offer and payout is recorded ([`lib/deskLedger.ts`](lib/deskLedger.ts)). Offers count
  toward the limits for 120 seconds; signed offers are checked on chain.
- **Limits that scale.** At most 40% of the reserve paid out a day and 25% on one flight, both shares of
  the reserve, so they grow with the desk. The desk always keeps a floor.

### Keeping prices fair: the rebalancer

Every freeze pushes its steps' prices up. The rebalancer ([`lib/rebalance.ts`](lib/rebalance.ts)) brings
each step back to fair value × (1 + load): it sells cover the desk bought at booking (`yesToUsdc`) or
buys the other side (`usdcToNo`). It runs hourly, with a budget per hold, a daily budget and a reserve
floor, all set from the environment.

### Settlement from a signed fare reading

No oracle prices one route on one date, so Freza reads it and publishes its work:

1. A fixed query: origin, destination, date, cabin, one adult, cheapest fare.
2. The raw result is archived and its **SHA-256** fingerprint published.
3. Fare, time, query and fingerprint are signed with **Ed25519** ([`lib/canonical.cjs`](lib/canonical.cjs)).
4. At **12:00 UTC** on the last day, every step settles on the **median across sources**, from a reading
   inside the hour, with `resolveMarket` on each of the five markets.
5. If no valid reading arrives within 24 hours, every holder is **refunded their fee**
   ([`keeper/refund.cjs`](keeper/refund.cjs)).

One pure, tested rule decides wait, attest, settle or refund: [`lib/settlement.cjs`](lib/settlement.cjs).
Every settlement is published at `/api/resolution-log`; every reading is in
[`data/attestations/`](data/attestations/).

### Both sides of every route

[`config/assets.cjs`](config/assets.cjs) holds one row per route; drop cover is derived from it, so rise
and drop can never disagree about the route or its fare feed. Both settle on the same reading.

## pm-AMM, end to end

Every step of a freeze is a pm-AMM instruction.

| Stage | When | pm-AMM | Where |
|---|---|---|---|
| **Open** | before sale | `createMarket` ×5 per side, seeded at the model's price | [`keeper/create-products.cjs`](keeper/create-products.cjs) |
| **Freeze** | day 0 | `swap` USDC → YES ×5, sized off the curve, fee-aware | [`lib/buy.cjs`](lib/buy.cjs) |
| **Rebalance** | hourly | `yesToUsdc` · `usdcToNo` back to target | [`lib/rebalance.ts`](lib/rebalance.ts) |
| **Book** | any day | YES → desk, USDC → traveller, one transaction | [`app/api/book`](app/api/book/route.ts) |
| **Settle** | day 14, 12:00 UTC | `resolveMarket` ×5 from the signed reading | [`keeper/resolve.cjs`](keeper/resolve.cjs) |
| **Claim** | after | `claimWinnings`: 1 YES → 1 USDC | [`keeper/claim.cjs`](keeper/claim.cjs) |

Five markets per freeze, ten per route, twenty live today.

## On-chain proof

Everything below is a real transaction or account on Solana, viewable on Solscan.

### Program and collateral

| | |
|---|---|
| pm-AMM program | [`GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y`](https://solscan.io/account/GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y?cluster=devnet) |
| USDC collateral (mUSDC) | [`3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ`](https://solscan.io/account/3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ?cluster=devnet) |

### Live markets: 20 pm-AMM markets, created by Freza

| Route | Side | Step | Level | Market | Created in |
|---|---|---|---|---|---|
| London → New York, economy | Rise | 1 | $410.00 | [`4FYSSw…feTo`](https://solscan.io/account/4FYSSwGRhSbyv4mGG2gia3n2yMPAZrTHM3T1AsKAfeTo?cluster=devnet) | [tx](https://solscan.io/tx/2GyPSHGqqNfF5inhjvP7aeiXrqr8Vgtd2yDa4XtXagf4WiFvtdUDtDRs6Az18Yrm8K5487DArvb8Cjtvy2SeJ4DB?cluster=devnet) |
| London → New York, economy | Rise | 2 | $430.00 | [`C6vM5J…vJE8`](https://solscan.io/account/C6vM5JzqSXqBJVH2QFJFTDSsHvuRsCaPsntvS1XZvJE8?cluster=devnet) | [tx](https://solscan.io/tx/44iZAWAYhw5S9KPPSrZPffT3Ejz9irKqKwbm8xnn7hyuFQTz9c21mj94qKdQADaLz7rhy8uAyspmEwTeuCXhZQDG?cluster=devnet) |
| London → New York, economy | Rise | 3 | $450.00 | [`EhPChs…j8Vx`](https://solscan.io/account/EhPChsP4BZpJWauirpdjuuAi9cPAiPWB74XHR76Zj8Vx?cluster=devnet) | [tx](https://solscan.io/tx/EdeLQ2xZDWhA5e3xq5MPv4AQspW1bMT8ct7XDJ5ioarXFs1sjiQiUe85KEEJwYk3cYDFAzamt3vKcg61UGaYo7r?cluster=devnet) |
| London → New York, economy | Rise | 4 | $470.00 | [`6Gkiv6…aXZv`](https://solscan.io/account/6Gkiv69U3PieBs3Akmm552KQ9bgQRMF3FTS9SNC9aXZv?cluster=devnet) | [tx](https://solscan.io/tx/5YCtqfwuR48U4ZjPKT2mdc1sWFVgNazxZKrpHdEyf9krZ64LGkfPkrnVeKQjC4eQiNV5jPDTabPMdUsP2Quot2i5?cluster=devnet) |
| London → New York, economy | Rise | 5 | $490.00 | [`5TBWFc…McQw`](https://solscan.io/account/5TBWFcLQ9nDVCn2dFpiShWGzNGLVgXuJPH5eB8nWMcQw?cluster=devnet) | [tx](https://solscan.io/tx/4fUbrgiCP43Lh458yLX4b3VExM7qd2ooy7Bz3Y7bZHaCczed1RCDxYn7Ts3sCy7SQ8eokYKpE6pxmCBPsqQrwRSc?cluster=devnet) |
| London → New York, economy | Drop | 1 | $390.00 | [`7MN4oM…Eed6`](https://solscan.io/account/7MN4oMvSXwSuCYUTiJcSpPvthrNMZATja1F5uvJAEed6?cluster=devnet) | [tx](https://solscan.io/tx/2k6XMMDKGaufXseXn9HvaeSYn8v2RxsRQox8EdWTzJbJ6U1Jsc6WK1qp5yKncBvkZEV926sXtasquov7Q9zKgFaz?cluster=devnet) |
| London → New York, economy | Drop | 2 | $370.00 | [`7NzNzL…SCzr`](https://solscan.io/account/7NzNzLHWciYa2R4D7wipLcNDHTXEQXNonbit1HBpSCzr?cluster=devnet) | [tx](https://solscan.io/tx/47SdZP69vPg1bqxZ9WoRH7M3WatXtVuzRPowkVyRwoc469PBE9659i7F5zkWG56qp3ExSdYaAk8qYhAd1PQFCzoW?cluster=devnet) |
| London → New York, economy | Drop | 3 | $350.00 | [`DGTLtE…zC2S`](https://solscan.io/account/DGTLtEPfiaKGT98Z2nasc5GCaG85rTAuWnK1ucDTzC2S?cluster=devnet) | [tx](https://solscan.io/tx/3jtA61cBg6RB7ycjtHXHs3DZtZbTqDoxEutVBJuPeQTzpxiScVQRn1yDR9UR7sqpwHJFSuAi2aVTCupjot7x5xfU?cluster=devnet) |
| London → New York, economy | Drop | 4 | $330.00 | [`5jwbd4…nv49`](https://solscan.io/account/5jwbd4omXccJJ9Vcyb9d47t5aeFibfoVNTWq1SWtnv49?cluster=devnet) | [tx](https://solscan.io/tx/ysFXNnqN8cq4ZtgDUBUideAgLXedB6Qan8vJB27yMaWiruLsHvrAfakFxVqS5owwsia8Yk8g6bNypRD3soFvCPW?cluster=devnet) |
| London → New York, economy | Drop | 5 | $310.00 | [`55pMpW…NMFk`](https://solscan.io/account/55pMpWp8saXp7ZrZpmEUqaGE9tw5bj2N5V7ZUKyGNMFk?cluster=devnet) | [tx](https://solscan.io/tx/2LXMx8pQbQSS6K3wF7C6kkbZH2T3kCFhiEWuzqfyqDzS85UfMteQnx5ncygRvEcfZfybh4jSjsgiCABmah941thZ?cluster=devnet) |
| Singapore → Tokyo, economy | Rise | 1 | $281.88 | [`BH9uxw…xFGX`](https://solscan.io/account/BH9uxwgbK6tngNpsTfYdUY3Pb6LvqkAFBwfiLriBxFGX?cluster=devnet) | [tx](https://solscan.io/tx/5xvBLzvk48kDPmva6yHjwpj6UDEuHmPQt4nvX7Td3QHaUUpm8ytWJGRCBYbmQqqZeDavgLJL5nbW6npBJCDChhtr?cluster=devnet) |
| Singapore → Tokyo, economy | Rise | 2 | $295.62 | [`84hZQX…TaCk`](https://solscan.io/account/84hZQXJuwJGKSKwNSKBSzNNwm6jmBtG6A2EKb33aTaCk?cluster=devnet) | [tx](https://solscan.io/tx/bH4yZB7VRDhvoJWYj6S1UWzL7xBWnobVwx2Y5cNLNoaDj7WBRhwVCzot8eejeFWxTronZWY6h4Z9gQaivDgKuUa?cluster=devnet) |
| Singapore → Tokyo, economy | Rise | 3 | $309.38 | [`DncvkG…XTq9`](https://solscan.io/account/DncvkG3SQTxN21XsAoGxRCLBEahZpPfZmDHsNucEXTq9?cluster=devnet) | [tx](https://solscan.io/tx/2GU1U5NYdTAzELFmFhAh5dscsBKyz5MyqLrY21DjnDWaA8j35YE1Digp1rYMNxU321L6iUigVyQqZnn3jjsMj4za?cluster=devnet) |
| Singapore → Tokyo, economy | Rise | 4 | $323.12 | [`77wzSC…Xh4i`](https://solscan.io/account/77wzSCmepbxxUo79Hvw6cv41uRUrBVjfspdMsKmaXh4i?cluster=devnet) | [tx](https://solscan.io/tx/5h9sozW7tiXU1cViB6VbevG7zGiUWKCbRz24APTCYEM8pZxQneUHRfWokTKwAj7KYjEAckREqZBc7qCyap2LEbd1?cluster=devnet) |
| Singapore → Tokyo, economy | Rise | 5 | $336.88 | [`2PJxom…ZFBr`](https://solscan.io/account/2PJxomFt2jBZoXLKrX4nfLoWrCEwFXnUkSkpWAQZZFBr?cluster=devnet) | [tx](https://solscan.io/tx/eLpLTy4Sk7cjT3JadtptDjAiF8bRLyq4vbL98uyopLKdznVpgpG15uKh7sE7en8qKobqpzRnnEv32rjewjhsvP1?cluster=devnet) |
| Singapore → Tokyo, economy | Drop | 1 | $268.12 | [`4Spf8V…UYwx`](https://solscan.io/account/4Spf8VLGSTf3nwmA8a567tVZz52Fq8do2eayP6SmUYwx?cluster=devnet) | [tx](https://solscan.io/tx/4zJPAb3A3NQXHi8zJGuhcENadjwSdv6ihQGqNzxpvnJqh7g28npJqeQ4pBdxut1TKsdDsdAwZyfPTym7Xe3YDZn8?cluster=devnet) |
| Singapore → Tokyo, economy | Drop | 2 | $254.38 | [`HqgU2k…AwwQ`](https://solscan.io/account/HqgU2kde6JswFBovzisYfzss2MoeKfPeM4JG5WRnAwwQ?cluster=devnet) | [tx](https://solscan.io/tx/5Zs6LJFnZBfjHqyhqfuUbc5puDBFayyRFBmnc6omcwMPKH6G1zEsn7jhnzFnEkvPyNK9kzdfwt5SVskk7AEQ3TB3?cluster=devnet) |
| Singapore → Tokyo, economy | Drop | 3 | $240.62 | [`6EPpq1…eq3X`](https://solscan.io/account/6EPpq1LYeMR7eg7Hw4QmxUD7hVUEpG4N9SPNF7d8eq3X?cluster=devnet) | [tx](https://solscan.io/tx/5kvvhnG6NR9VPJaV36J7nzRsEt9K1tuT8RS9iHQFav8AGiyChX2jboybvMNecFt79LcYV4yEuEKivz1xV4Y1YMrm?cluster=devnet) |
| Singapore → Tokyo, economy | Drop | 4 | $226.88 | [`68mvq8…kLFB`](https://solscan.io/account/68mvq8v3paDqkTSokX2ZQUWf92MaFEEy9Sm7LT1RkLFB?cluster=devnet) | [tx](https://solscan.io/tx/2YHUToU34BDNkjkFha7Ns4sUq1r5SufSntQTFppdUtHJBeBqJSk8oZdq2qU7kpjLw749uEBEnmiBB6djWucuiYtP?cluster=devnet) |
| Singapore → Tokyo, economy | Drop | 5 | $213.12 | [`B1eNs2…MjU2`](https://solscan.io/account/B1eNs2swDKL2oVUGPPvXpg7QV4URFA2apC3xizmuMjU2?cluster=devnet) | [tx](https://solscan.io/tx/25JkYHccZZxLxzf43DfsjbpL23n2kt99ja5bmLc7J81BH1amVE2n9airNJ1nLD85s3GDyRcosVqY2BFnCK9nMW11?cluster=devnet) |

### A freeze: five swaps, one per step

[Step 1](https://solscan.io/tx/KFUPHUFkj6J6yLC3nYWMmomPek5ujqaTUNxvhrb1rVTW4L9m4Bi176jJuHm7nwBNJNL6eYxGEdU9GtZ6UuMej6o?cluster=devnet) ·
[Step 2](https://solscan.io/tx/wqpCeADwU5vM9MZmt3AzAP9qPgFQZaWxHCcRuuHk9G5UXGRJEsCPi9XnCtbfeYiJHro2MPjK4JdvWwizuCHGQ1L?cluster=devnet) ·
[Step 3](https://solscan.io/tx/5pXyxBox2vDryGDGy3hcEow442aU2HUutNxLW71Kv7hPjXhb9aKWzw22eeTHcFTUQrKrPbykbfKUxhn4cJTAu96N?cluster=devnet) ·
[Step 4](https://solscan.io/tx/63DL23BPzVceYNz5Av3K2KKmtoyzS8RFut7bkaSyEeTVLa1vv4pPcAbyv2TbEja8gPHpRG1w49DGH29BV8Bhk42r?cluster=devnet) ·
[Step 5](https://solscan.io/tx/3vknCdX4u7xnQpK6MqMbe9jua2eToBbEXFJDDJUS2afvqYW68wfrpR4jHdcVef47xVht8LK5uXapgEUsqW6srGyE?cluster=devnet)

### Booking: cover to the desk, USDC to the traveller, one transaction each

| Paid to the traveller | Transaction |
|---|---|
| 6.94 USDC | [`4zu5V41A…`](https://solscan.io/tx/4zu5V41Apr5RFyrmNn7QYvDNZaiKriFDwKrCqcziGnwrgu6jiFRF3F6jDsWE3r5dChCsrwRk63bCHoFvuYv39Bdz?cluster=devnet) |
| 11.95 USDC | [`AdSUFipa…`](https://solscan.io/tx/AdSUFipahzBe5B6v7oU4xk2bwmp2VoxQ25156BMWzsgbKL5FHgT4kYUyzMSaG2TZ6e5EisMYbKdLcMJUSh7a5rN?cluster=devnet) |
| 12.67 USDC | [`2iGS4EZA…`](https://solscan.io/tx/2iGS4EZAApxYx9kHxt51xdUTn8UMadcnSVoyaB9pL2xRc1fmQfPjGR9FSF36prtk4zRkC39iEwjLBe2cTpEU2XPc?cluster=devnet) |

### A claim paying out

[4.935306 YES → 4.935306 USDC](https://solscan.io/tx/45XYXC4wDparKGa7RXdxTZV5NjFa3fkf8QHzjUWYty5Y2iP18HZ9zWcr74K9KXfVZRJVb6D7rC2mxewpgAgCgzqv?cluster=devnet)
via `claimWinnings`.

### Signed fare readings

| Route | Fare | SHA-256 of the raw result | Ed25519 signature | Signer |
|---|---|---|---|---|
| London → New York | $400 | `b6757adfd6786132…` | `5GFLQedXrA6b4JiM…` | [`EFGG7W…`](https://solscan.io/account/EFGG7WAY4oAEcHytPkfhQ9kTum5zMbgPWfracvvy42uW?cluster=devnet) |
| Singapore → Tokyo | $275 | `a987a8af37fc974d…` | `SdYRFGBvhfCBAaJQ…` | [`EFGG7W…`](https://solscan.io/account/EFGG7WAY4oAEcHytPkfhQ9kTum5zMbgPWfracvvy42uW?cluster=devnet) |

Full readings, raw results included: [`data/attestations/`](data/attestations/).

## Run it yourself

```bash
npm install                  # Node >= 20
cp .env.example .env.local   # then fill in the keys below
npm run dev                  # http://localhost:3000
npm test                     # 106 unit tests, no network
```

| Variable | What for |
|---|---|
| `SERPAPI_API_KEY` | live Google Flights search |
| `PYTH_API_KEY` | market data sources |
| `REBALANCE_SECRET` | protects `/api/rebalance` |

## Run the keeper

```bash
solana-keygen new --no-bip39-passphrase -o keeper/keeper-keypair.json   # git-ignored; keep a copy offline

npm run attest -- --asset fare-lhr-jfk-eco --snapshot data/fare-snapshots/LHR-JFK-2027-02-04-ECONOMY.json
npm run create-products -- --asset fare-lhr-jfk-eco      # ~0.2 SOL per ladder
npm run settle -- --once                                 # one settlement pass
npm run rebalance -- --dry                               # what the rebalancer would trade
npm run record-fares                                     # today's fare for every route on sale
npm run measure-cu                                       # compute per swap, measured on chain
```

Three jobs keep it running. Each has a launchd template in [`scripts/`](scripts/):

| Job | Schedule | Template |
|---|---|---|
| Settlement | every 10 minutes | `scripts/app.freza.settle.plist` |
| Rebalancer | hourly | `scripts/app.freza.rebalance.plist` |
| Fare record | daily | `scripts/app.freza.record-fares.plist` |

```bash
sed "s#__ROOT__#$PWD#g; s#__NODE__#$(which node)#g" scripts/app.freza.settle.plist \
  > ~/Library/LaunchAgents/app.freza.settle.plist
launchctl load ~/Library/LaunchAgents/app.freza.settle.plist
```

More sources make the settlement median harder to bend:

```bash
npm run attest -- --asset fare-lhr-jfk-eco --manual --site skyscanner --price <fare> --screenshot ./sky.png
```

## API

| Endpoint | What it does |
|---|---|
| `/api/quote` | fee, payout table and per-step prices for a route and seats |
| `/api/book` | `GET ?wallet=` what the desk pays today · `POST` the desk's offer, unsigned, with a nonce |
| `/api/book/send` | checks, co-signs and sends the traveller-signed offer |
| `/api/positions` | a wallet's holds, read from its tokens |
| `/api/flights` | live flight search |
| `/api/products` | routes on sale and their markets |
| `/api/resolution-log` | every settlement, with its fare and evidence fingerprint |
| `/api/rebalance` | one rebalancer run (secret required) |

## Repo map

```
app/                 landing · /flights · /lock · /positions · /tickets · /wallet · /how-it-works
                     /pitch · /deck · /architecture
app/api/             quote · book · book/send · products · positions · flights · rebalance · resolution-log
components/          LockFlow · BuyPanel · PositionCard · BookFlight · Globe · deck/ · …
lib/
  pricing-core.cjs   the pricing engine: app, keeper and tests share it
  buy.cjs            one swap per step, compute budget, fee-aware slippage
  pmamm.ts           pm-AMM client
  quote.ts           fee, payout table, 15% guard
  desk.ts            what the desk pays for cover at booking
  deskLedger.ts      the desk's offers and payouts
  rebalance.ts       steps back to fair value
  settlement.cjs     wait · attest · settle · refund, as one pure rule
  canonical.cjs      attestation signing and verification
  fareHistory.cjs    daily fare histories
  sources/           price sources and the fare-v1 adapter
keeper/              attest · create-products · settle-auto · resolve · claim · refund · rebalance
                     record-fares · measure-cu
config/assets.cjs    one row per route; drop cover is derived from it
data/                products · attestations · fare snapshots and histories · desk payouts
programs/price_lock/ Anchor program
scripts/             backtest · desk margin · pricing cross-check · launchd templates
```

## Testing

```bash
npm test                  # 106 unit tests: pricing, settlement rule, attestations, desk, flights
npm run typecheck
npm run verify:pricing    # independent Python cross-check of the pricing vectors
npm run test:devnet       # real on-chain transactions
```

## Prior art

| Who | What | Freza |
|---|---|---|
| Hopper Price Freeze | holds a fare for a deposit, on Hopper's balance sheet | open markets on chain, any route, both directions |
| Airline fare holds | 24–72 hours, one airline | 14 days, any airline, paid out at booking |

Freezing a fare is a proven product. Building it from curve-priced prediction markets, so any route on
any date can be covered in the open, is new.

## Roadmap

- **Any route, on demand.** Opening a route is one row of config and one keeper command; next, open a
  route the moment a traveller searches it.
- **More fare sources.** Settlement already takes the median across sources; each new booking site is
  one more signed reading.
- **A deeper desk.** Its limits are shares of its reserve, so they grow with it. Outside liquidity
  providers can earn the pm-AMM fees on every freeze.
- **Inside booking flows.** A freeze is five tokens and one quote call. Any travel app can offer it at
  checkout and let Freza price and settle it.

## License

MIT, see [`LICENSE`](LICENSE).

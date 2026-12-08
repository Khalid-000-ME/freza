<img src="public/logo.svg" alt="Freza" width="44" />

# Freza

**Freeze a flight fare. Book when you're ready. Get paid if it moved.**

Freza freezes the fare of a flight you haven't booked yet. You pay a small fee, about 7% of the
fare for two weeks, and if the fare rises Freza pays you the rise. Book through Freza and your
freeze is paid out on the spot, in the same transaction. Already booked? Drop cover pays you if
the fare falls after you paid.

Every freeze is a ladder of five [pm-AMM](https://pm-amm-devnet.vercel.app) binary markets on
Solana, priced from real Google Flights fares and settled from a signed, published fare reading.

| | |
|---|---|
| Routes on sale | London → New York, Singapore → Tokyo · rise and drop cover |
| Network | Solana test network · pm-AMM program [`GV1FMG…N16y`](https://solscan.io/account/GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y?cluster=devnet) |
| Collateral | mUSDC [`3WQ8hC…MEWZ`](https://solscan.io/account/3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ?cluster=devnet) |
| Wallet | none to install: a burner wallet is created and funded in the browser |
| Technical deck | `/deck` in the running app · architecture at `/architecture` |

```bash
npm install          # Node >= 20
npm run dev          # http://localhost:3000
npm test             # 106 unit tests, no network
```

---

## The product

**Freeze.** Pick a flight, choose seats, see the fee and the exact payout table, and freeze. Five
transactions land, one per step of the ladder. If the fare rises, each step it passes pays out.

**Book and get paid on the spot.** When the fare is right, book from My holds. In one transaction
your cover goes to the Freza desk and the desk pays you its market value in mUSDC. The ticket
shows exactly what the freeze saved you.

**Both sides of every route.** Someone who hasn't booked fears a rise; someone who has booked fears
a drop. Freza sells both on the same fare reading, so travellers largely fund each other and Freza
is never a one-way bet on rising fares.

| Route | Fare | 14-day freeze |
|---|---|---|
| London → New York, economy | $400 | $27.40 (6.85%) |
| Singapore → Tokyo, economy | $275 | $18.84 (6.85%) |

## Architecture

<img src="docs/architecture.png" alt="Freza architecture" width="100%" />

One pricing engine, [`lib/pricing-core.cjs`](lib/pricing-core.cjs), quotes every freeze, seeds
every market, values cover at booking and sets the rebalancer's targets. The browser, the server,
the keeper and the test suite all run the same file.

## How it works

### A freeze is five binary markets

Nobody trades "the London–New York economy fare on 4 February", so there is no order book to
hedge against. A pm-AMM market quotes a binary outcome from its reserves alone, with liquidity that
concentrates as expiry nears:

```
(y − x)·Φ(z) + L√(T−t)·φ(z) − y = 0        z = (y − x) / L√(T−t)        price = Φ(z)
```

Each step asks *does the fare finish above this level?* The levels sit at the middle of each 5%
band (2.5, 7.5, 12.5, 17.5 and 22.5% above the frozen fare), so the ladder pays, on average,
exactly the rise you suffered, up to 25%. Drop cover is the mirror ladder below the fare.

### Pricing from how fares really move

Each step is a digital option, `P(fare ≥ K) = Φ(d₂)` with
`d₂ = [ln(S/K) + μ − σ²T/2] / σ√T`.

- **σ is measured** per route, from real 14-day fare moves in Google Flights price histories, with
  a 75% yearly floor.
- **μ is the booking curve:** fares are flat until about three weeks out, then climb at the 21, 14,
  7 and 3-day fences. Any part of a hold inside that window is priced with the climb.
- **Backtested:** [`scripts/backtest-holds.cjs`](scripts/backtest-holds.cjs) replays every past
  14-day hold on saved histories. On New York → Los Angeles, a naive 35% volatility paid out 1.53×
  its fees; the measured 73% brings that to 0.78×.
- **Guarded:** a freeze whose fee would pass 15% of the fare is never sold.

### Buying on chain

A pm-AMM swap solves the invariant on chain: 567k–733k compute units each, against 1.4M per
transaction. [`lib/buy.cjs`](lib/buy.cjs) plans the buy by measured compute and size, one
transaction per step, each with its own compute budget and token accounts.

| Measured | |
|---|---|
| Compute per swap | 567,431 CU near 43% on the curve, 733,304 CU at the 1% tail |
| Size per step | 660 bytes of 1,232 |
| Opening a route | about 0.2 SOL per five-market ladder |

### Settlement from a signed fare reading

No oracle prices one route on one date, so Freza reads it and publishes its work:

1. A fixed query: origin, destination, date, cabin, one adult, cheapest fare.
2. The raw result is archived and its **SHA-256** fingerprint published.
3. Fare, time, query and fingerprint are signed with **Ed25519**
   ([`lib/canonical.cjs`](lib/canonical.cjs)).
4. At **12:00 UTC** on the last day, every step settles on the **median across sources**, from a
   reading inside the hour, with `resolveMarket` on each of the five markets.
5. If no valid reading arrives within 24 hours, every holder is **refunded their fee**.

One pure, tested rule decides wait, attest, settle or refund:
[`lib/settlement.cjs`](lib/settlement.cjs). Every settlement is logged at `/api/resolution-log`.

### The desk: paid at booking

Booking cashes the freeze out ([`app/api/book`](app/api/book/route.ts)):

- **Price.** Each step at its market value today, the chance it still pays at expiry given today's
  real fare and the days left, less the desk's 30% cut ([`lib/desk.ts`](lib/desk.ts)).
  [`scripts/measure-desk-margin.cjs`](scripts/measure-desk-margin.cjs) replays every hold on real
  histories: on the routes on sale, the desk breaks even at 21%.
- **Signed by the customer, sent by the server.** The customer signs the desk's offer; the server
  checks it is that exact offer, adds the desk's signature and sends it
  ([`app/api/book/send`](app/api/book/send/route.ts)). The desk's ledger sees every payout that
  leaves ([`lib/deskLedger.ts`](lib/deskLedger.ts)).
- **Limits that scale.** At most 40% of the reserve paid out a day and 25% carried on one flight,
  both shares of the reserve, so they grow with the desk.

### Prices that stay fair

Every freeze pushes its steps' prices up. The rebalancer ([`lib/rebalance.ts`](lib/rebalance.ts))
brings each step back to fair value × (1 + load): it sells cover the desk bought at booking, or buys
the other side, on a budget per hold and per day.

## pm-AMM, end to end

| What | How | Where |
|---|---|---|
| Open a route | `createMarket` for each of five steps per side, seeded at the model's price | [`keeper/create-products.cjs`](keeper/create-products.cjs) |
| Freeze | One `swap` per step, sized off the curve, fee-aware | [`lib/buy.cjs`](lib/buy.cjs) |
| Book | Cover and mUSDC change hands in one transaction | [`app/api/book`](app/api/book/route.ts) |
| Rebalance | `yesToUsdc` / `usdcToNo` swaps back to target | [`lib/rebalance.ts`](lib/rebalance.ts) |
| Settle | `resolveMarket` per step from the signed reading | [`keeper/resolve.cjs`](keeper/resolve.cjs) |
| Claim | `claimWinnings` burns each winning YES for 1 mUSDC | [`keeper/claim.cjs`](keeper/claim.cjs) |

Live market: London → New York, step 1, [`4FYSSw…feTo`](https://solscan.io/account/4FYSSwGRhSbyv4mGG2gia3n2yMPAZrTHM3T1AsKAfeTo?cluster=devnet).
A five-step buy ([1](https://solscan.io/tx/KFUPHUFkj6J6yLC3nYWMmomPek5ujqaTUNxvhrb1rVTW4L9m4Bi176jJuHm7nwBNJNL6eYxGEdU9GtZ6UuMej6o?cluster=devnet) · [2](https://solscan.io/tx/wqpCeADwU5vM9MZmt3AzAP9qPgFQZaWxHCcRuuHk9G5UXGRJEsCPi9XnCtbfeYiJHro2MPjK4JdvWwizuCHGQ1L?cluster=devnet) · [3](https://solscan.io/tx/5pXyxBox2vDryGDGy3hcEow442aU2HUutNxLW71Kv7hPjXhb9aKWzw22eeTHcFTUQrKrPbykbfKUxhn4cJTAu96N?cluster=devnet) · [4](https://solscan.io/tx/63DL23BPzVceYNz5Av3K2KKmtoyzS8RFut7bkaSyEeTVLa1vv4pPcAbyv2TbEja8gPHpRG1w49DGH29BV8Bhk42r?cluster=devnet) · [5](https://solscan.io/tx/3vknCdX4u7xnQpK6MqMbe9jua2eToBbEXFJDDJUS2afvqYW68wfrpR4jHdcVef47xVht8LK5uXapgEUsqW6srGyE?cluster=devnet))
and a claim paying out ([4.935306 YES → 4.935306 mUSDC](https://solscan.io/tx/45XYXC4wDparKGa7RXdxTZV5NjFa3fkf8QHzjUWYty5Y2iP18HZ9zWcr74K9KXfVZRJVb6D7rC2mxewpgAgCgzqv?cluster=devnet)).

## Run the keeper

```bash
solana-keygen new --no-bip39-passphrase -o keeper/keeper-keypair.json   # git-ignored; keep a copy offline

npm run attest -- --asset fare-lhr-jfk-eco --snapshot data/fare-snapshots/LHR-JFK-2027-02-04-ECONOMY.json
npm run create-products -- --asset fare-lhr-jfk-eco      # ~0.2 SOL per ladder
npm run settle -- --once                                 # one settlement pass
npm run rebalance -- --dry                               # what the rebalancer would trade
npm run record-fares                                     # today's fare for every route on sale
```

Three jobs keep it running. Each has a launchd template in [`scripts/`](scripts/):

| Job | Schedule | Template |
|---|---|---|
| Settlement | every 10 minutes | `scripts/app.freza.settle.plist` |
| Rebalancer | hourly (needs `REBALANCE_SECRET`) | `scripts/app.freza.rebalance.plist` |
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

## Repo map

```
app/                 landing · /lock · /positions · /tickets · /how-it-works · /deck · /architecture
app/api/             quote · book · book/send · rebalance · positions · flights · resolution-log
components/          LockFlow · BuyPanel · PositionCard · BookFlight · Globe · deck/ · …
lib/
  pricing-core.cjs   the pricing engine: app, keeper and tests share it
  buy.cjs            one swap per step, compute budget, fee-aware slippage
  desk.ts            what the desk pays for cover at booking
  deskLedger.ts      the desk's payouts, offered and sent
  rebalance.ts       steps back to fair value
  settlement.cjs     wait · attest · settle · refund, as one pure rule
  canonical.cjs      attestation signing and verification
  fareHistory.cjs    daily fare histories
  sources/           price sources and the fare-v1 adapter
keeper/              attest · create-products · settle-auto · resolve · claim · refund · rebalance · record-fares
config/assets.cjs    one row per route; drop cover is derived from it
programs/price_lock/ Anchor program
```

## Testing

```bash
npm test                          # pricing, settlement rule, attestations, flights
python3 scripts/verify-pricing.py # independent cross-check of the pricing vectors
npm run test:devnet               # real on-chain transactions
```

## Prior art

| Who | What | Freza |
|---|---|---|
| **Hopper** Price Freeze | Holds a fare for a deposit, on Hopper's balance sheet | Open markets on chain, any route, both directions |
| Airline fare holds | 24–72 hours, one airline | 14 days, any airline, paid out at booking |

Freezing a fare is not new. Building it from curve-priced markets, so any route on any date can be
covered in the open, is.

## License

MIT, see [`LICENSE`](LICENSE).

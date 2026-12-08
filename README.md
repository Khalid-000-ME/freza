<img src="public/logo.svg" alt="Freza" width="44" />

# Freza

**Freeze flight rates before they go up, buy the whole on your wish**

Freza lets you freeze the fare of a flight you have not booked yet. You pay a small fee — about
7% of the fare for two weeks — and if the fare rises before you buy, Freza pays you the
difference. Each hold is a ladder of five [pm-AMM](https://pm-amm-devnet.vercel.app) binary
markets on Solana, one for each 5% step the fare could rise.

---

## Run it

| | |
|---|---|
| Network | Solana test network (test funds) |
| pm-AMM program | [`GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y`](https://solscan.io/account/GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y?cluster=devnet) |
| Collateral | mUSDC [`3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ`](https://solscan.io/account/3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ?cluster=devnet) (6 dp) |
| Wallet needed | none — a burner is created in the browser and funded from the pm-AMM faucet |
| Settlement log | [`data/resolution-log.json`](data/resolution-log.json), served at `/api/resolution-log` |

```bash
npm install                       # Node >= 20
npm test                          # unit tests, no network
npm run dev                       # http://localhost:3000
```

## Two sides of every route

- **Haven't booked yet?** Freeze the fare: if it rises, Freza pays you the rise.
- **Already booked?** Protect what you paid: if the fare drops afterwards, Freza pays you the drop.

Both sides of a route settle from the same signed fare reading. Selling both means travellers
mostly pay each other — whichever way the fare moves, the other side's fees help fund the winners
— so Freza isn't a one-way bet against rising fares.

## How a fare is frozen

1. **Pick a route.** Today's fare is shown — say $400 for London → New York, economy.
2. **Choose seats.** The hold covers that fare for each seat.
3. **Pay the fee.** For a 14-day hold it is about 7% of the fare, priced on the route's measured swings.
4. **If the fare rises, you are paid.** In steps of 5%, up to 25% above the fare you held.
5. **Book when you're ready, and get paid on the spot.** See [Booking](#booking-the-desk-pays-on-the-spot).

| Route | Fare | Hold for 14 days |
|---|---|---|
| London → New York, economy | $400 | $27.40 (6.85%) |
| Singapore → Tokyo, economy | $275 | $18.84 (6.85%) |

The fee is computed by [`lib/pricing-core.cjs`](lib/pricing-core.cjs), the same file the keeper
and the tests use. It prices each route on its own measured 14-day fare swings (never below 75% a
year, the level measured on real Google Flights histories) and adds the expected climb for any
part of a hold that falls in the last three weeks before departure. A hold whose fee would pass 15%
of the fare is not sold. `node scripts/backtest-holds.cjs` replays every past 14-day hold on the
saved routes: on New York → Los Angeles, at the original 35% guess the holds paid out 1.53× their
fees; at its measured 73%, 0.78×. The routes on sale are calmer (11% and 14% measured) and are
priced at the 75% floor, because two quiet months say little about the next two weeks. While the
desk's reserve is small they sell up to two seats per freeze. Freza pays cash; it does not hold the seat — the ticket is bought from the airline.

New York → Los Angeles is configured but off: it departs in holiday week, six days after a hold
would end, so the model expects the fare to keep climbing and a freeze would cost nearly what it
covers. Holds suit flights that leave well after the hold ends.

## Booking: the desk pays on the spot

A freeze settles when the hold ends, but people book when the fare is right. So booking through
Freza cashes the freeze out: in **one transaction** the customer's cover tokens go to the Freza desk
(the keeper wallet) and the desk pays mUSDC back ([`app/api/book`](app/api/book/route.ts)).

- **Price.** Each step at its market price today — the model's chance it still pays at the end of
  the hold, from today's real fare (one live search per route per day,
  [`lib/bookingFare.ts`](lib/bookingFare.ts)), the route's volatility and the days left — less the
  desk's **30% cut** ([`lib/desk.ts`](lib/desk.ts)). `node scripts/measure-desk-margin.cjs` replays
  every hold on the saved histories, booked on each day the fare had risen: on the routes on sale
  the desk breaks even at a 21% cut. New York → Los Angeles in holiday week needed 39%.
- **Limits.** At most 40% of the desk's reserve paid out a day (`DESK_DAILY_SHARE`), at most 25%
  carried on one flight (`DESK_FLIGHT_SHARE`), and never below a 50 mUSDC floor.
- **Only real payouts count.** The server builds an offer, the customer signs it and hands it back,
  and the server checks it is that offer, adds the desk's signature and sends it
  ([`app/api/book/send`](app/api/book/send/route.ts)). Unsent offers stop counting after two minutes;
  signed ones are checked on chain first ([`lib/deskLedger.ts`](lib/deskLedger.ts)).
- **Drop protection** has nothing to book: it is for a fare already paid, and settles at the end.

## Built on pm-AMM

| What | How | Where |
|---|---|---|
| A hold is pm-AMM markets | Five binary markets per route, one per 5% step of a rise | [`keeper/create-products.cjs`](keeper/create-products.cjs) |
| Buying a hold | One `ix.swap` per rung, sized off the curve price | [`lib/buy.cjs`](lib/buy.cjs) |
| Settling | `resolveMarket` per rung from the attested fare at expiry | [`keeper/resolve.cjs`](keeper/resolve.cjs) |
| Paying out | `claimWinnings` burns each winning YES for 1 mUSDC | [`components/PositionCard.tsx`](components/PositionCard.tsx), [`keeper/claim.cjs`](keeper/claim.cjs) |
| Units and fees | `toRaw`/`toHuman` at every boundary; the 2% swap fee priced in | [`lib/pricing-core.cjs`](lib/pricing-core.cjs) |
| Test network only | Import-time guard throws on any other network | [`config/runtime.cjs`](config/runtime.cjs) |
| No wallet install | Browser burner, auto-funded from the faucet | [`lib/burner.ts`](lib/burner.ts) |

## What has run on chain

These transactions use **probe markets** — pm-AMM markets with fixed seed prices and no fare
behind them — to prove the mechanics a fare hold rides on. No fare hold has settled yet; that
needs a fare attested at its 12:00 UTC expiry.

| Mechanic | Evidence |
|---|---|
| Buying a five-rung ladder | one transaction per rung — [1](https://solscan.io/tx/KFUPHUFkj6J6yLC3nYWMmomPek5ujqaTUNxvhrb1rVTW4L9m4Bi176jJuHm7nwBNJNL6eYxGEdU9GtZ6UuMej6o?cluster=devnet) · [2](https://solscan.io/tx/wqpCeADwU5vM9MZmt3AzAP9qPgFQZaWxHCcRuuHk9G5UXGRJEsCPi9XnCtbfeYiJHro2MPjK4JdvWwizuCHGQ1L?cluster=devnet) · [3](https://solscan.io/tx/5pXyxBox2vDryGDGy3hcEow442aU2HUutNxLW71Kv7hPjXhb9aKWzw22eeTHcFTUQrKrPbykbfKUxhn4cJTAu96N?cluster=devnet) · [4](https://solscan.io/tx/63DL23BPzVceYNz5Av3K2KKmtoyzS8RFut7bkaSyEeTVLa1vv4pPcAbyv2TbEja8gPHpRG1w49DGH29BV8Bhk42r?cluster=devnet) · [5](https://solscan.io/tx/3vknCdX4u7xnQpK6MqMbe9jua2eToBbEXFJDDJUS2afvqYW68wfrpR4jHdcVef47xVht8LK5uXapgEUsqW6srGyE?cluster=devnet) |
| A claim paying out | [4.935306 YES burned for 4.935306 mUSDC](https://solscan.io/tx/45XYXC4wDparKGa7RXdxTZV5NjFa3fkf8QHzjUWYty5Y2iP18HZ9zWcr74K9KXfVZRJVb6D7rC2mxewpgAgCgzqv?cluster=devnet) |
| Refusing to settle on a stale reading | a product with no fresh reading was skipped and left for the next pass |

Measured along the way:

| | |
|---|---|
| Compute per swap | 567,431 CU near 43% on the curve, up to 733,304 CU at the 1% tail |
| Compute for five rungs | ~3.34M CU, so a hold is bought as **one transaction per rung** |
| Transaction size | 660 bytes per rung, well under the 1232-byte limit |
| Cost to open a route | about 0.04 SOL per rung, 0.2 SOL for a five-rung ladder |

`npm run measure-cu` and `npm run prove-claim` reproduce these.

## Where the fare comes from

No oracle publishes the price of one route on one date, so Freza reads it:

1. The operator runs a fixed, published query — origin, destination, date, cabin, one passenger,
   cheapest fare.
2. The raw result is archived and its fingerprint published.
3. The fare, time, query and fingerprint are signed with the keeper's key.

Anyone can repeat the query and check the hash. This is a **trusted operator, not a trustless
oracle**; the step to trustless is a median of several independent fare sources with a dispute
window, and the code is shaped for it — every source is a `PriceSource`
([`lib/sources/index.ts`](lib/sources/index.ts)).

Every hold expires at **12:00 UTC** on its last day. The keeper settles from the fare attested
closest to that moment, and **refuses to settle** if that reading is more than an hour away, is
unsigned, or its hash does not match the archive.

## Architecture

<img src="docs/architecture.svg" alt="Freza architecture" width="100%" />

```mermaid
sequenceDiagram
  participant T as Traveller
  participant A as Freza app
  participant O as Operator
  participant P as pm-AMM
  O->>A: attest today's fare (signed + hashed)
  O->>P: open a 5-rung ladder for the route
  T->>A: route, seats
  A-->>T: fee, payout table, cap
  T->>P: one swap per rung
  P-->>T: YES tokens = the hold
  O->>A: attest the fare at 12:00 UTC expiry
  O->>P: resolveMarket per rung
  T->>P: claimWinnings on winning rungs
```

## Run the keeper

```bash
solana-keygen new --no-bip39-passphrase -o keeper/keeper-keypair.json
# fund it at https://faucet.solana.com (test network)

# 1. attest today's fare for a route
npm run attest -- --asset fare-lhr-jfk-eco --manual --price 96.40 --screenshot ./fare.png

# 2. open a hold on that route (~0.2 SOL)
npm run create-products -- --asset fare-lhr-jfk-eco

# 3. settlement runs itself: one pass every 10 minutes (see below)
npm run settle -- --once
```

### Settlement, automatically

`keeper/settle-auto.cjs` follows one tested rule ([`lib/settlement.cjs`](lib/settlement.cjs)) for every hold:

| When | What it does |
|---|---|
| 11:00–13:00 UTC on the last day, no reading | records one (`SETTLE_FARE_SOURCE=serpapi`, about one search per route), or prints the manual command |
| a valid reading exists, after 12:00 | settles every step on the **median across sources** |
| no valid reading by 12:00 UTC the next day | **refunds** every holder the fee they paid, then closes the markets |

Install it on macOS so it runs while the machine is on:

```bash
sed "s#__ROOT__#$PWD#g; s#__NODE__#$(which node)#g" scripts/app.freza.settle.plist \
  > ~/Library/LaunchAgents/app.freza.settle.plist
launchctl load ~/Library/LaunchAgents/app.freza.settle.plist   # logs: data/settle.log
```

On Linux, the same thing from cron: `*/10 * * * * cd /path/to/freza && node keeper/settle-auto.cjs --once >> data/settle.log 2>&1`.

Buying cover pushes a step's price up, and after enough freezes a route costs too much to sell. The rebalancer brings each step back to its target price with small desk trades: it sells cover the desk bought at booking first, and buys the other side otherwise, spending at most 10 mUSDC per hold a run and 60 a day, and never taking the reserve below 300 (`REBALANCE_HOLD_BUDGET`, `REBALANCE_DAILY_BUDGET`, `REBALANCE_FLOOR`). It calls the running app, so set `REBALANCE_SECRET` in `.env.local` and run it hourly:

```bash
npm run rebalance -- --dry   # report only
sed "s#__ROOT__#$PWD#g; s#__NODE__#$(which node)#g" scripts/app.freza.rebalance.plist \
  > ~/Library/LaunchAgents/app.freza.rebalance.plist
launchctl load ~/Library/LaunchAgents/app.freza.rebalance.plist   # logs: data/rebalance.log
```

Fare histories drive the volatility and the desk's cut, and Google's own history only reaches back about 60 days.
`npm run record-fares` saves each route's cheapest fare once a day ([`lib/fareHistory.cjs`](lib/fareHistory.cjs)),
reusing the day's booking search when there was one, so at most one search per route a day:

```bash
sed "s#__ROOT__#$PWD#g; s#__NODE__#$(which node)#g" scripts/app.freza.record-fares.plist \
  > ~/Library/LaunchAgents/app.freza.record-fares.plist
launchctl load ~/Library/LaunchAgents/app.freza.record-fares.plist   # logs: data/record-fares.log
```

More sources make the median harder to bend. Read the fare off other booking sites in the window:

```bash
npm run attest -- --asset fare-lhr-jfk-eco --manual --site skyscanner --price <fare> --screenshot ./sky.png
npm run attest -- --asset fare-lhr-jfk-eco --manual --site kayak      --price <fare> --screenshot ./kayak.png
```

### Keep the keeper key safe

Only `keeper/keeper-keypair.json` can settle Freza's markets. pm-AMM binary markets have no
permissionless timeout, so **if this key is lost, no hold can ever settle or be refunded.** Keep an
offline copy (a password manager or an encrypted USB stick), never in the repo: it is git-ignored on
purpose. Refunds are paid from this wallet, so keep some mUSDC in it too.

### Deploying

The keeper writes `data/products.json`, `data/resolution-log.json` and `data/attestations/`, and the
app reads them. The simplest deployment that keeps them in step is one machine running both
`npm run build && npm start` and the settlement job. A serverless host (Vercel) can serve the app
only if those files move to a small database or object store that the keeper also writes to.

## Repo map

```
app/                 landing · /lock (routes, then seats → review) · /positions · /how-it-works · /tickets · /wallet
app/api/book         the desk's offer at booking; book/send checks, co-signs and sends it
components/          LockFlow · BuyPanel · PayoutDisclosure · PositionCard · Hash · Navbar · …
lib/
  pricing-core.cjs   the pricing engine, shared by app, keeper and tests
  quote.ts           fee for N seats at the attested fare, payout table
  buy.cjs            one swap per rung, compute budget, adaptive slippage floor
  sources/           PriceSource · attested fares (+ fare-v1 adapter) · simulated
  canonical.cjs      attestation signing and verification
  desk.ts            what the desk pays for cover at booking
  deskLedger.ts      the desk's daily payouts, offered and sent
  rebalance.ts       brings step prices back to fair value
  fareHistory.cjs    daily fare histories, Google's and our own
keeper/              attest · create-products · resolve · claim · measure-cu · prove-claim · rebalance · record-fares
config/assets.cjs    one row per route
programs/price_lock/ Phase 2 Anchor program
```

## Testing

```bash
npm test                          # unit tests: pricing, guards, expiry, attestations
python3 scripts/verify-pricing.py # independent cross-check of the pricing vectors
npm run test:devnet               # opt-in: real test-network transactions
```

## Prior art

| Who | What | How Freza differs |
|---|---|---|
| **Hopper** Price Freeze | Holds a fare for a deposit and covers a rise | Off-chain, on Hopper's balance sheet, and Hopper holds the seat |
| Airline fare holds | Hold a fare 24–72h for a fee | Hours not weeks, one airline's inventory only |

Freezing a fare is not new. Building it from curve-priced markets, so any route on any date can be
covered in the open, is.

## License

MIT — see [`LICENSE`](LICENSE).

"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plane, X } from "lucide-react";
import { txUrl } from "@/lib/explorer";
import { usd } from "@/lib/format";
import type { FlightOffer } from "@/lib/flights/serpapi.cjs";
import { referenceFrom, type DemoTicket } from "@/lib/tickets";
import { Logo } from "./Logo";
import type { useBurnerWallet } from "@/lib/useBurnerWallet";
import { DESK_CUT } from "@/lib/desk";
import { settlementSide } from "@/lib/pricing";

type Route = { from: string; to: string; date: string; cabin: string };

const hhmm = (s: string) => s.slice(11, 16);

/**
 * Booking. Pick a flight on the held route and the freeze is cashed out on the
 * spot: the desk takes your cover and pays its market price at today's fare,
 * less its cut, in the same transaction. The desk then waits for settlement and
 * carries the risk that the fare falls back.
 */
export function BookFlight({
  route,
  productId,
  seats,
  heldFare,
  strikes,
  balances,
  direction,
  burner,
  onBooked,
  onClose,
}: {
  route: Route;
  productId: string;
  seats: number;
  heldFare: number;
  strikes: number[];
  balances: number[];
  direction: "up" | "down";
  burner: ReturnType<typeof useBurnerWallet>;
  onBooked: (t: DemoTicket) => void;
  onClose: () => void;
}) {
  const [picked, setPicked] = useState<FlightOffer | null>(null);
  const [status, setStatus] = useState<"idle" | "paying" | "failed">("idle");
  const [error, setError] = useState<string | null>(null);

  /* Today's real flights and fare, from one search per route per day. */
  const wallet = burner.publicKey?.toBase58() ?? "";
  const offers = useQuery<{
    fare: number;
    offers: FlightOffer[];
    fetchedAt: number;
    quote: { worth: number; market: number; payout: number } | null;
  }>({
    queryKey: ["book", productId, wallet],
    queryFn: async () => {
      const r = await fetch(`/api/book?productId=${encodeURIComponent(productId)}&wallet=${wallet}`);
      const body = await r.json();
      if (!r.ok) throw new Error(body.error ?? "Today's fares could not be loaded.");
      return body;
    },
    staleTime: 10 * 60_000,
  });

  const nowPrice = (o: FlightOffer) => Math.round(o.price);
  const list = offers.data?.offers ?? [];
  const fareToday = offers.data?.fare ?? heldFare;
  const change = (fareToday - heldFare) / heldFare;
  /* What the freeze would pay if it settled at today's fare: 1 mUSDC per token on every step passed. */
  const holdValue =
    offers.data?.quote?.worth ??
    strikes.reduce((sum, k, i) => (settlementSide(fareToday, k, direction) === "yes" ? sum + (balances[i] ?? 0) : sum), 0);
  const withoutFreeze = picked ? nowPrice(picked) * seats : 0;
  /* What the desk pays now: the server's quote, the same number the booking pays. */
  const cashout = offers.data?.quote?.payout ?? 0;
  const short = (burner.balances?.sol ?? 0) < 0.001;

  async function pay() {
    if (!picked || !burner.client || !burner.publicKey) return;
    setStatus("paying");
    setError(null);
    try {
      const r = await fetch("/api/book", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ wallet: burner.publicKey.toBase58(), productId }),
      });
      const quote = await r.json();
      if (!r.ok) throw new Error(quote.error ?? "booking failed");
      const sig = await burner.signAndSend(quote.tx);
      const first = picked.segments[0];
      const last = picked.segments[picked.segments.length - 1];
      onBooked({
        id: sig,
        wallet: burner.publicKey.toBase58(),
        productId,
        from: route.from,
        to: route.to,
        date: route.date,
        cabin: route.cabin,
        airline: picked.airline,
        flightNumbers: picked.segments.map((s) => s.flightNumber),
        departs: first?.departs ?? "",
        arrives: last?.arrives ?? "",
        seats,
        pricePerSeat: nowPrice(picked),
        holdValueAtBooking: quote.payout,
        heldFare,
        fareAtBooking: quote.fare,
        signature: sig,
        bookedAt: Math.floor(Date.now() / 1000),
        reference: referenceFrom(sig),
        paidOut: true,
      });
      await burner.refresh();
    } catch (e) {
      setStatus("failed");
      setError(e instanceof Error ? e.message.slice(0, 160) : String(e));
    }
  }

  return (
    <div className="rounded-[24px] border border-edge bg-surface-2 p-5 sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="eyebrow">Book</p>
          <h4 className="mt-2 text-xl font-medium">
            {route.from} → {route.to} · {route.date}
          </h4>
          <p className="mt-1 text-sm text-dim">
            {seats} seat{seats > 1 ? "s" : ""}.{" "}
            {offers.data
              ? `Fares today are ${Math.abs(Math.round(change * 100))}% ${change >= 0 ? "above" : "below"} the day you froze.`
              : "Reading today's fares…"}
          </p>
        </div>
        <button type="button" className="icon-btn bg-surface" aria-label="Close" onClick={onClose}>
          <X className="h-4 w-4" />
        </button>
      </div>

      {offers.isLoading ? <p className="mt-5 text-sm text-dim">Loading today's flights…</p> : null}
      {offers.error ? <p className="mt-5 text-sm text-down">{(offers.error as Error).message}</p> : null}

      <ul className="mt-5 space-y-2">
        {list.map((o) => {
          const on = picked?.id === o.id;
          return (
            <li key={o.id}>
              <button
                type="button"
                onClick={() => setPicked(o)}
                className={`flex w-full items-center gap-4 rounded-2xl border bg-surface px-4 py-3 text-left transition-colors ${on ? "border-text" : "border-edge hover:border-edge-strong"}`}
              >
                <Plane className="h-4 w-4 shrink-0 text-faint" />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">
                    {hhmm(o.segments[0]?.departs ?? "")} – {hhmm(o.segments[o.segments.length - 1]?.arrives ?? "")}
                    <span className="ml-2 text-sm font-normal text-dim">{o.stops === 0 ? "Direct" : `${o.stops} stop`}</span>
                  </span>
                  <span className="block truncate text-xs text-dim">
                    {o.airline} · {o.segments.map((s) => s.flightNumber).join(", ")}
                  </span>
                </span>
                <span className="text-lg tabular-nums">{usd(nowPrice(o), 0)}</span>
              </button>
            </li>
          );
        })}
      </ul>

      {picked ? (
        <div className="mt-5 rounded-2xl bg-surface p-4">
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-xl bg-surface-2 p-3">
              <p className="label">Fare when you froze</p>
              <p className="mt-1 text-lg tabular-nums">{usd(heldFare, 0)}</p>
            </div>
            <div className="rounded-xl bg-surface-2 p-3">
              <p className="label">Cheapest fare today</p>
              <p className="mt-1 text-lg tabular-nums">
                {usd(fareToday, 0)}{" "}
                <span className={`text-sm ${change >= 0 ? "text-down" : "text-up"}`}>
                  {change >= 0 ? "+" : "−"}
                  {Math.abs(Math.round(change * 100))}%
                </span>
              </p>
            </div>
          </div>
          <dl className="mt-4 space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-dim">Ticket today ({seats} × {usd(nowPrice(picked), 0)})</dt>
              <dd className="font-medium tabular-nums">{usd(withoutFreeze)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-dim">Your freeze pays if it settled today (fare at {usd(fareToday, 0)})</dt>
              <dd className="tabular-nums text-dim">{usd(holdValue)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-dim">Paid to you now: its market price, less the desk's {Math.round(DESK_CUT * 100)}%</dt>
              <dd className="font-medium tabular-nums text-up">−{usd(cashout)}</dd>
            </div>
            <div className="flex justify-between border-t border-edge pt-2 text-base">
              <dt>The ticket costs you</dt>
              <dd className="font-medium tabular-nums">{usd(Math.max(0, withoutFreeze - cashout))}</dd>
            </div>
          </dl>
          <p className="mt-3 rounded-xl bg-up/10 px-3 py-2 text-sm text-up">
            {cashout > 0 ? `Your freeze pays you ${usd(cashout)} the moment you book.` : "Your freeze is worth nothing at today's fare, so it pays nothing if you book now."}
          </p>
          <p className="mt-2 text-xs text-faint">
            The ticket is paid to the airline. Booking hands your cover to the Freza desk and pays you in mUSDC in one transaction. The desk pays each step's price today, the chance it still pays when the hold ends, so a step the fare has passed pays more as the end nears, and one it hasn't passed yet still pays a little. The desk then waits for settlement and takes the risk that the fare falls back. The hold leaves My holds.
          </p>
          <button type="button" className="btn-primary mt-4 w-full py-3.5" disabled={status === "paying" || short || !burner.client} onClick={pay}>
            {status === "paying" ? "Booking…" : short ? "Top up your wallet to book" : `Book and receive ${usd(cashout)}`}
          </button>
          {short ? <p className="mt-2 text-xs text-dim">Your wallet needs a little SOL for the network fee. Get test funds from the Wallet page.</p> : null}
          {error ? <p className="mt-2 text-sm text-down">Not booked, nothing paid: {error}</p> : null}
        </div>
      ) : null}
    </div>
  );
}

/** Bars for the stub's barcode, derived from the booking signature so each ticket differs. */
function bars(seed: string) {
  return Array.from(seed.slice(0, 44)).map((ch) => 1 + (ch.charCodeAt(0) % 4));
}

/**
 * A booked ticket: a light pass with a dark tear-off stub, notched
 * where they meet. Side by side on wide screens, stacked on narrow ones.
 */
export function BoardingPass({ t }: { t: DemoTicket }) {
  return (
    <div className="relative flex flex-col overflow-hidden rounded-[24px] text-[#0a0a0a] ring-1 ring-white/15 drop-shadow-[0_20px_40px_rgba(0,0,0,0.45)] sm:flex-row">
      {/* Black brand panel */}
      <div className="flex items-center justify-between bg-[#0a0a0a] px-5 py-3 text-white sm:w-16 sm:flex-col sm:justify-between sm:px-0 sm:py-5">
        <Logo className="h-7 w-7" />
        <span className="font-code text-[0.65rem] uppercase tracking-[0.3em] text-white/70 sm:[writing-mode:vertical-rl] sm:rotate-180">Freza</span>
      </div>

      {/* Main pass */}
      <div className="flex-1 bg-[#f4f4f2] px-6 pb-6 pt-5">
        <div className="flex items-center justify-between">
          <span className="truncate text-xs text-[#0a0a0a]/55">{t.airline}</span>
          <span className="shrink-0 whitespace-nowrap rounded-full bg-[#0a0a0a]/[0.06] px-2.5 py-1 font-code text-[0.65rem] uppercase tracking-[0.16em] text-[#0a0a0a]/60">
            Boarding pass
          </span>
        </div>

        <div className="mt-6 flex items-end justify-between gap-3">
          <div>
            <p className="text-[2.6rem] font-medium leading-none tracking-tight">{t.from}</p>
            <p className="mt-2 font-code text-xs text-[#0a0a0a]/55">{hhmm(t.departs)}</p>
          </div>
          <div className="mb-5 flex flex-1 items-center gap-2 text-[#0a0a0a]/35">
            <span className="h-px flex-1 border-t border-dashed border-current" />
            <Plane className="h-4 w-4 text-[#0a0a0a]" />
            <span className="h-px flex-1 border-t border-dashed border-current" />
          </div>
          <div className="text-right">
            <p className="text-[2.6rem] font-medium leading-none tracking-tight">{t.to}</p>
            <p className="mt-2 font-code text-xs text-[#0a0a0a]/55">{hhmm(t.arrives)}</p>
          </div>
        </div>

        <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4 text-sm sm:grid-cols-[auto_minmax(0,1fr)_auto_auto]">
          {[
            ["Date", t.date],
            ["Flight", t.flightNumbers.join(" + ")],
            ["Cabin", t.cabin.charAt(0) + t.cabin.slice(1).toLowerCase().replace("_", " ")],
            ["Seats", String(t.seats)],
          ].map(([k, v]) => (
            <div key={k} className="min-w-0">
              <dt className="font-code text-[0.62rem] uppercase tracking-[0.14em] text-[#0a0a0a]/45">{k}</dt>
              <dd className="mt-1 truncate font-medium">{v}</dd>
            </div>
          ))}
        </dl>

      </div>

      {/* Perforation, with a notch cut at each end */}
      <div className="relative bg-[#f4f4f2] sm:w-0 sm:bg-[linear-gradient(90deg,#f4f4f2_50%,#e6e6e1_50%)]">
        <span className="absolute -left-3 top-1/2 h-6 w-6 -translate-y-1/2 rounded-full bg-ink sm:left-1/2 sm:top-0 sm:-translate-x-1/2" />
        <span className="absolute -right-3 top-1/2 h-6 w-6 -translate-y-1/2 rounded-full bg-ink sm:bottom-0 sm:left-1/2 sm:right-auto sm:top-auto sm:-translate-x-1/2 sm:translate-y-1/2" />
        <span className="mx-5 block border-t-2 border-dashed border-[#0a0a0a]/20 sm:mx-0 sm:my-5 sm:h-[calc(100%-2.5rem)] sm:border-l-2 sm:border-t-0" />
      </div>

      {/* Stub */}
      <div className="flex flex-col justify-between gap-4 bg-[#e6e6e1] px-6 py-5 sm:w-[11rem]">
        <div>
          <p className="font-code text-[0.62rem] uppercase tracking-[0.14em] text-[#0a0a0a]/45">Ref</p>
          <p className="mt-1 font-code text-lg tracking-[0.12em]">{t.reference}</p>
          {t.paidOut ? (
            <div
              className="mt-4 flex h-[4.5rem] w-[4.5rem] -rotate-12 flex-col items-center justify-center rounded-full border-2 border-[#15803d]/70 text-[#15803d]"
              title="What the freeze paid on this ticket"
            >
              <span className="font-code text-[0.5rem] uppercase tracking-[0.18em]">Saved</span>
              <span className="text-sm font-medium leading-tight">{usd(t.holdValueAtBooking, 0)}</span>
              <span className="font-code text-[0.45rem] uppercase tracking-[0.18em] opacity-80">Freza</span>
            </div>
          ) : (
            /* Booked before payouts at booking: nothing paid yet, so no amount to stamp. */
            <div
              className="mt-4 flex h-[4.5rem] w-[4.5rem] -rotate-12 flex-col items-center justify-center rounded-full border-2 border-dashed border-[#0a0a0a]/35 text-center text-[#0a0a0a]/55"
              title="Collect this freeze's payout from My holds"
            >
              <span className="font-code text-[0.5rem] uppercase leading-tight tracking-[0.14em]">Payout<br />to collect</span>
            </div>
          )}
        </div>
        <div className="flex h-12 items-stretch gap-[2px]" aria-hidden="true">
          {bars(t.signature).map((w, i) => (
            <span key={i} className="bg-[#0a0a0a]" style={{ width: w }} />
          ))}
        </div>
        <a href={txUrl(t.signature)} target="_blank" rel="noreferrer" className="font-code text-[0.7rem] text-[#0a0a0a]/55 hover:text-[#0a0a0a]">
          payment {t.signature.slice(0, 6)}… ↗
        </a>
      </div>
    </div>
  );
}

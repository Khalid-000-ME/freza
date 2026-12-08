"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { PublicKey } from "@solana/web3.js";
import {
  createAssociatedTokenAccountIdempotentInstruction,
  createTransferInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import { Plane, X } from "lucide-react";
import { PUBLIC_CONFIG } from "@/config/public";
import { txUrl } from "@/lib/explorer";
import { usd } from "@/lib/format";
import type { FlightOffer } from "@/lib/flights/serpapi.cjs";
import { referenceFrom, type DemoTicket } from "@/lib/tickets";
import { Logo } from "./Logo";
import type { useBurnerWallet } from "@/lib/useBurnerWallet";
import { BOOKING_DEPOSIT, DEMO_RISE, fareAtBooking } from "@/lib/demoFare";
import { settlementSide } from "@/lib/pricing";

type Route = { from: string; to: string; date: string; cabin: string };

const hhmm = (s: string) => s.slice(11, 16);

/**
 * Booking. Pick a flight on the held route, pay for it in test
 * mUSDC, get a boarding pass. The hold is untouched: it still pays out at
 * settlement, which is what makes the ticket cost what it did when you froze.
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

  const offers = useQuery<{ offers: FlightOffer[] }>({
    queryKey: ["book", route],
    queryFn: async () => {
      const qs = new URLSearchParams({ from: route.from, to: route.to, date: route.date, cabin: route.cabin });
      const r = await fetch(`/api/flights/search?${qs}`);
      if (!r.ok) throw new Error((await r.json()).error ?? "search failed");
      return r.json();
    },
  });

  /* Every fare has risen by the one sampled amount since you froze. */
  const nowPrice = (o: FlightOffer) => Math.round(o.price * (1 + DEMO_RISE));
  const list = (offers.data?.offers ?? []).slice().sort((a, b) => a.price - b.price).slice(0, 8);
  const fareToday = fareAtBooking(heldFare);
  /* What the freeze pays at today's fare: 1 mUSDC per token on every step passed. */
  const holdValue = strikes.reduce(
    (sum, k, i) => (settlementSide(fareToday, k, direction) === "yes" ? sum + (balances[i] ?? 0) : sum),
    0,
  );
  const total = picked ? nowPrice(picked) * seats : 0;
  const withoutFreeze = picked ? nowPrice(picked) * seats : 0;
  const balance = burner.balances?.usdc ?? 0;
  const short = balance < BOOKING_DEPOSIT;

  async function pay() {
    if (!picked || !burner.client || !burner.publicKey) return;
    setStatus("paying");
    setError(null);
    try {
      const mint = new PublicKey(PUBLIC_CONFIG.usdcMint);
      const desk = new PublicKey(PUBLIC_CONFIG.travelDesk);
      const from = getAssociatedTokenAddressSync(mint, burner.publicKey);
      const to = getAssociatedTokenAddressSync(mint, desk);
      const raw = BigInt(Math.round(BOOKING_DEPOSIT * 1e6));
      const sig = await burner.client.sendIxs([
        createAssociatedTokenAccountIdempotentInstruction(burner.publicKey, to, desk, mint),
        createTransferInstruction(from, to, burner.publicKey, raw),
      ]);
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
        holdValueAtBooking: holdValue,
        heldFare,
        fareAtBooking: fareToday,
        signature: sig,
        bookedAt: Math.floor(Date.now() / 1000),
        reference: referenceFrom(sig),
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
            {seats} seat{seats > 1 ? "s" : ""}. Fares today are {Math.round(DEMO_RISE * 100)}% above the day you froze.
          </p>
        </div>
        <button type="button" className="icon-btn bg-surface" aria-label="Close" onClick={onClose}>
          <X className="h-4 w-4" />
        </button>
      </div>

      {offers.isLoading ? <p className="mt-5 text-sm text-dim">Loading flights…</p> : null}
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
                {usd(fareToday, 0)} <span className="text-sm text-down">+{Math.round(DEMO_RISE * 100)}%</span>
              </p>
            </div>
          </div>
          <dl className="mt-4 space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-dim">Ticket today ({seats} × {usd(nowPrice(picked), 0)})</dt>
              <dd className="font-medium tabular-nums">{usd(withoutFreeze)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-dim">Your freeze pays (fare at {usd(fareToday, 0)})</dt>
              <dd className="font-medium tabular-nums text-up">−{usd(holdValue)}</dd>
            </div>
            <div className="flex justify-between border-t border-edge pt-2 text-base">
              <dt>The ticket really costs you</dt>
              <dd className="font-medium tabular-nums">{usd(Math.max(0, withoutFreeze - holdValue))}</dd>
            </div>
          </dl>
          <p className="mt-3 rounded-xl bg-up/10 px-3 py-2 text-sm text-up">
            Freezing saved you {usd(holdValue)} on this booking.
          </p>
          <p className="mt-2 text-xs text-faint">
            The ticket is paid to the airline. On chain you only pay a {usd(BOOKING_DEPOSIT)} mUSDC booking deposit, as a record. The freeze pays out on its last day; claim it from My holds.
          </p>
          <button type="button" className="btn-primary mt-4 w-full py-3.5" disabled={status === "paying" || short || !burner.client} onClick={pay}>
            {status === "paying" ? "Booking…" : short ? "Top up your wallet to book" : `Book for ${usd(Math.max(0, total - holdValue))} after your freeze`}
          </button>
          {short ? <p className="mt-2 text-xs text-dim">Get test funds from the Wallet page.</p> : null}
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
  const ticket = t.pricePerSeat * t.seats;
  const paid = Math.max(0, ticket - t.holdValueAtBooking);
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

        <dl className="mt-6 grid grid-cols-[auto_minmax(0,1fr)_auto] gap-x-6 gap-y-3 text-sm">
          {[
            ["Date", t.date],
            ["Flight", t.flightNumbers.join(" + ")],
            ["Seats", String(t.seats)],
          ].map(([k, v]) => (
            <div key={k} className="min-w-0">
              <dt className="font-code text-[0.62rem] uppercase tracking-[0.14em] text-[#0a0a0a]/45">{k}</dt>
              <dd className="mt-1 truncate font-medium">{v}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-2xl bg-[#0a0a0a]/[0.05] px-4 py-3 text-sm">
          <span className="whitespace-nowrap text-xs text-[#0a0a0a]/60">
            Ticket {usd(ticket)} <span className="text-[#15803d]">− {usd(t.holdValueAtBooking)}</span>
          </span>
          <span className="whitespace-nowrap font-medium">You paid {usd(paid)}</span>
        </div>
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
          <p className="mt-3 font-code text-[0.62rem] uppercase tracking-[0.14em] text-[#0a0a0a]/45">Saved</p>
          <p className="mt-1 text-lg font-medium text-[#15803d]">{usd(t.holdValueAtBooking)}</p>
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

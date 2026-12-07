"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeftRight, Bookmark, BookmarkCheck, Plane, Search, X } from "lucide-react";
import { AirportField, type Place } from "./AirportField";
import { HoldPanel, type OpenHold } from "./HoldPanel";
import { useWatchlist } from "./useWatchlist";
import type { FlightOffer, PriceInsights } from "@/lib/flights/serpapi.cjs";
import { usd } from "@/lib/format";

type Cabin = "ECONOMY" | "PREMIUM_ECONOMY" | "BUSINESS" | "FIRST";
type Query = { from: Place; to: Place; date: string; cabin: Cabin };

type Results = {
  offers: FlightOffer[];
  insights: PriceInsights | null;
  fetchedAt: number;
  sigma: number;
  hold: OpenHold;
  dropHold: OpenHold;
  error?: string;
};

const CABIN_LABEL: Record<Cabin, string> = {
  ECONOMY: "Economy",
  PREMIUM_ECONOMY: "Premium economy",
  BUSINESS: "Business",
  FIRST: "First",
};

/** One tap fills the form. The first three are the routes Freza can open holds on. */
const ROUTES: [Place, Place, string][] = [
  [{ iata: "DEL", city: "New Delhi" }, { iata: "DXB", city: "Dubai" }, "2027-01-14"],
  [{ iata: "DEL", city: "New Delhi" }, { iata: "BOM", city: "Mumbai" }, "2027-01-14"],
  [{ iata: "BOM", city: "Mumbai" }, { iata: "LHR", city: "London" }, "2027-02-11"],
  [{ iata: "MAA", city: "Chennai" }, { iata: "SIN", city: "Singapore" }, "2027-01-21"],
  [{ iata: "BLR", city: "Bangalore" }, { iata: "BKK", city: "Bangkok" }, "2027-02-04"],
  [{ iata: "LHR", city: "London" }, { iata: "JFK", city: "New York" }, "2027-01-28"],
];

const keyOf = (q: Query) => `${q.from.iata}-${q.to.iata}-${q.date}-${q.cabin}`;
const duration = (m: number) => `${Math.floor(m / 60)}h ${m % 60}m`;
const clock = (t: string) => t.slice(11, 16);

function dayShift(o: FlightOffer) {
  const days = (s: string) => Date.parse(`${s.slice(0, 10)}T00:00:00Z`) / 86_400_000;
  return days(o.segments[o.segments.length - 1].arrives) - days(o.segments[0].departs);
}

function History({ points }: { points: PriceInsights["history"] }) {
  if (points.length < 2) return null;
  const lo = Math.min(...points.map((p) => p.price));
  const hi = Math.max(...points.map((p) => p.price));
  const d = points
    .map((p, i) => `${(i / (points.length - 1)) * 300},${58 - ((p.price - lo) / (hi - lo || 1)) * 52}`)
    .join(" ");
  const since = new Date(points[0].t * 1000).toISOString().slice(0, 10);
  return (
    <figure className="mt-4">
      <svg viewBox="0 0 300 62" preserveAspectRatio="none" className="h-16 w-full" role="img" aria-label={`Lowest fare since ${since}, from ${usd(lo, 0)} to ${usd(hi, 0)}`}>
        <polyline points={d} fill="none" stroke="var(--action)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      </svg>
      <figcaption className="flex justify-between text-xs text-faint">
        <span>Lowest fare since {since}</span>
        <span>
          {usd(lo, 0)} to {usd(hi, 0)}
        </span>
      </figcaption>
    </figure>
  );
}

/** Builds the results-page link for a search. */
function resultsHref(q: Query, travellers: number) {
  const p = new URLSearchParams({
    from: q.from.iata,
    fromCity: q.from.city,
    to: q.to.iata,
    toCity: q.to.city,
    date: q.date,
    cabin: q.cabin,
    pax: String(travellers),
  });
  return `/flights?${p}`;
}

/**
 * The search form. On the landing page ("form") a search opens the results
 * page; on the results page ("results") it searches in place.
 */
export function FlightSearch({ variant = "form" }: { variant?: "form" | "results" }) {
  const router = useRouter();
  const params = useSearchParams();
  const [from, setFrom] = useState<Place | null>(ROUTES[0][0]);
  const [to, setTo] = useState<Place | null>(ROUTES[0][1]);
  const [date, setDate] = useState(ROUTES[0][2]);
  const [travellers, setTravellers] = useState(1);
  const [cabin, setCabin] = useState<Cabin>("ECONOMY");
  const [query, setQuery] = useState<Query | null>(null);
  const [sort, setSort] = useState<"price" | "duration">("price");
  const [limit, setLimit] = useState(15);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [today, setToday] = useState("");
  const results = useRef<HTMLDivElement>(null);
  const saved = useQuery<{ mode: "saved" | "live"; routes: { from: Place; to: Place; date: string; cabin: Cabin }[] }>({
    queryKey: ["saved-routes"],
    queryFn: async () => (await fetch("/api/flights/saved")).json(),
  });
  const chips: [Place, Place, string][] =
    saved.data?.mode === "saved" ? saved.data.routes.map((r) => [r.from, r.to, r.date]) : ROUTES;
  const panel = useRef<HTMLDivElement>(null);
  const watch = useWatchlist();

  useEffect(() => setToday(new Date().toISOString().slice(0, 10)), []);

  const search = useQuery<Results>({
    queryKey: ["flights", query && keyOf(query)],
    enabled: Boolean(query),
    staleTime: 10 * 60_000,
    retry: false,
    queryFn: async () => {
      const q = query!;
      const res = await fetch(
        `/api/flights/search?from=${q.from.iata}&to=${q.to.iata}&date=${q.date}&cabin=${q.cabin}`,
      );
      return res.json();
    },
  });

  const data = search.data && !search.data.error ? search.data : null;
  const cheapest = data?.offers[0]?.price;
  const offers = useMemo(
    () =>
      [...(data?.offers ?? [])].sort((a, b) =>
        sort === "price" ? a.price - b.price : a.durationMins - b.durationMins,
      ),
    [data, sort],
  );

  const selected = offers.find((o) => o.id === selectedId) ?? offers.find((o) => o.price === cheapest) ?? null;

  const observe = watch.observe;
  useEffect(() => {
    if (query && cheapest && data) observe(keyOf(query), cheapest, data.fetchedAt);
  }, [query, cheapest, data, observe]);

  /* On the results page, start from the search in the address bar. */
  useEffect(() => {
    if (variant !== "results") return;
    const f = params.get("from"), t = params.get("to"), d = params.get("date");
    if (!f || !t || !d) return;
    const q: Query = {
      from: { iata: f, city: params.get("fromCity") ?? f },
      to: { iata: t, city: params.get("toCity") ?? t },
      date: d,
      cabin: ((params.get("cabin") as Cabin) ?? "ECONOMY"),
    };
    setTravellers(Math.min(4, Math.max(1, Number(params.get("pax")) || 1)));
    setFrom(q.from);
    setTo(q.to);
    setDate(q.date);
    setCabin(q.cabin);
    setQuery(q);
  }, [variant, params]);

  function run(q: Query) {
    if (variant === "form") {
      router.push(resultsHref(q, travellers));
      return;
    }
    router.replace(resultsHref(q, travellers), { scroll: false });
    setFrom(q.from);
    setTo(q.to);
    setDate(q.date);
    setCabin(q.cabin);
    setQuery(q);
    setLimit(15);
    setSelectedId(null);
    setTimeout(() => results.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  }

  const watched = query ? watch.items.some((w) => w.key === keyOf(query)) : false;
  const ready = from && to && date && from.iata !== to.iata;

  return (
    <section id="flights" aria-label="Search flights">
      <div className="mx-auto w-[min(1400px,calc(100%-2rem))] pt-20">
        <div className="rounded-[40px] border border-edge bg-surface-2 px-5 pb-12 pt-6 shadow-[0_-20px_60px_rgba(0,0,0,0.5)] sm:px-10 sm:pb-14 sm:pt-8">
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-1">
            <h2 className="text-xl font-medium sm:text-2xl">Search flights</h2>
            <p className="text-sm text-dim">Track a fare. Freeze it when you like.</p>
          </div>

          <form
            className="mt-5 flex flex-col gap-1 lg:flex-row"
            onSubmit={(e) => {
              e.preventDefault();
              if (ready) run({ from, to, date, cabin });
            }}
          >
            <div className="grid flex-1 gap-2 sm:grid-cols-2 lg:grid-cols-[1.2fr_auto_1.2fr_1fr_1.3fr]">
              <AirportField label="From" value={from} onChange={setFrom} className="rounded-2xl border border-edge" />
              <button
                type="button"
                aria-label="Swap airports"
                className="hidden items-center justify-center rounded-2xl border border-edge bg-surface px-3 lg:flex"
                onClick={() => {
                  setFrom(to);
                  setTo(from);
                }}
              >
                <ArrowLeftRight className="h-4 w-4" />
              </button>
              <AirportField label="To" value={to} onChange={setTo} className="rounded-2xl border border-edge" />
              <label className="block rounded-2xl border border-edge bg-surface px-4 py-3">
                <span className="block text-xs font-medium text-faint">Depart</span>
                <input
                  type="date"
                  min={today}
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full bg-transparent text-base text-text outline-none"
                />
              </label>
              <div className="rounded-2xl border border-edge bg-surface px-4 py-3">
                <span className="block text-xs font-medium text-faint">Travellers and cabin</span>
                <div className="flex gap-2">
                  <select
                    aria-label="Travellers"
                    value={travellers}
                    onChange={(e) => setTravellers(Number(e.target.value))}
                    className="bg-transparent text-base text-text outline-none"
                  >
                    {[1, 2, 3, 4].map((n) => (
                      <option key={n} value={n}>
                        {n} adult{n > 1 ? "s" : ""}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Cabin"
                    value={cabin}
                    onChange={(e) => setCabin(e.target.value as Cabin)}
                    className="min-w-0 flex-1 bg-transparent text-base text-text outline-none"
                  >
                    {(Object.keys(CABIN_LABEL) as Cabin[]).map((c) => (
                      <option key={c} value={c}>
                        {CABIN_LABEL[c]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
            <button
              type="submit"
              disabled={!ready}
              className="btn-primary mt-2 px-8 py-4 text-base lg:ml-3 lg:mt-0"
            >
              <Search className="h-4 w-4" />
              Search
            </button>
          </form>

          <div className="mt-6 flex flex-wrap justify-center gap-2">
            {chips.map(([a, b, d]) => (
              <button
                key={`${a.iata}${b.iata}`}
                type="button"
                onClick={() => run({ from: a, to: b, date: d, cabin: "ECONOMY" })}
                className="rounded-full border border-edge-strong bg-surface px-4 py-2 text-sm text-text transition-colors hover:border-text"
              >
                {a.city} to {b.city}
              </button>
            ))}
          </div>
          {saved.data?.mode === "saved" ? (
            <p className="mt-4 text-center font-code text-xs text-faint">
              Showing saved real results from Google Flights while the app is being built. Live search is off.
            </p>
          ) : null}
        </div>
      </div>

      {variant === "results" ? (
      <div ref={results} className="shell scroll-mt-24 py-8">
        {watch.items.length > 0 ? (
          <div className="mb-8">
            <h3 className="label">Tracking</h3>
            <ul className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {watch.items.map((w) => {
                const change = w.lastPrice - w.savedPrice;
                return (
                  <li key={w.key} className="card flex items-center gap-3 py-3">
                    <button
                      type="button"
                      className="min-w-0 flex-1 text-left"
                      onClick={() => run({ from: w.from, to: w.to, date: w.date, cabin: w.cabin as Cabin })}
                    >
                      <span className="block font-medium">
                        {w.from.iata} to {w.to.iata}
                      </span>
                      <span className="block text-xs text-faint">{w.date}</span>
                    </button>
                    <span className="text-right">
                      <span className="block font-mono">{usd(w.lastPrice, 0)}</span>
                      <span className={`block text-xs ${change > 0 ? "text-down" : change < 0 ? "text-up" : "text-faint"}`}>
                        {change === 0 ? "no change" : `${change > 0 ? "up" : "down"} ${usd(Math.abs(change), 0)}`}
                      </span>
                    </span>
                    <button type="button" aria-label="Stop tracking" onClick={() => watch.remove(w.key)}>
                      <X className="h-4 w-4 text-faint" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}

        {search.isFetching && !data ? (
          <div className="space-y-3" aria-busy="true">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="card h-24 animate-pulse" />
            ))}
          </div>
        ) : null}

        {search.data?.error ? <p className="card text-sm text-warn">{search.data.error}</p> : null}
        {search.isError ? <p className="card text-sm text-warn">The search did not go through. Try again.</p> : null}
        {data && data.offers.length === 0 ? <p className="card text-sm text-dim">No flights found for that date.</p> : null}

        {query && data && cheapest ? (
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
            <div>
              <div className="card">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-xl font-medium">
                      {query.from.city} to {query.to.city}
                    </h3>
                    <p className="text-sm text-dim">
                      {data.offers.length} flights · {query.date} · from {usd(cheapest, 0)}
                      {data.insights?.level ? ` · prices are ${data.insights.level} right now` : ""}
                    </p>
                    {data.insights?.typicalRange ? (
                      <p className="text-xs text-faint">
                        Usually {usd(data.insights.typicalRange[0], 0)} to {usd(data.insights.typicalRange[1], 0)}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() =>
                        watch.toggle({
                          key: keyOf(query),
                          from: query.from,
                          to: query.to,
                          date: query.date,
                          cabin: query.cabin,
                          savedPrice: cheapest,
                          lastPrice: cheapest,
                          lastAt: data.fetchedAt,
                        })
                      }
                    >
                      {watched ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
                      {watched ? "Tracking" : "Track"}
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost lg:hidden"
                      onClick={() => panel.current?.scrollIntoView({ behavior: "smooth" })}
                    >
                      Freeze?
                    </button>
                  </div>
                </div>
                <History points={data.insights?.history ?? []} />
                <p className="mt-3 text-xs text-faint">
                  Google Flights via SerpApi, per person, USD. Checked{" "}
                  {new Date(data.fetchedAt * 1000).toLocaleString()}.
                </p>
              </div>

              <div className="mt-4 flex gap-2">
                {(["price", "duration"] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={sort === s}
                    onClick={() => setSort(s)}
                    className={`rounded-full px-4 py-1.5 text-sm ${sort === s ? "bg-text text-surface" : "bg-surface text-dim"}`}
                  >
                    {s === "price" ? "Cheapest" : "Fastest"}
                  </button>
                ))}
              </div>

              <ul className="mt-3 space-y-3">
                {offers.slice(0, limit).map((o) => {
                  const isSel = selected?.id === o.id;
                  return (
                    <li key={o.id}>
                      <button
                        type="button"
                        aria-expanded={isSel}
                        onClick={() => {
                          setSelectedId(o.id);
                          if (window.innerWidth < 1024) panel.current?.scrollIntoView({ behavior: "smooth" });
                        }}
                        className={`card flex w-full flex-wrap items-center gap-x-5 gap-y-2 text-left transition-shadow hover:shadow-md ${isSel ? "ring-2 ring-text" : ""}`}
                      >
                        {o.logo ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={o.logo} alt="" className="h-10 w-10 rounded-[10px] bg-white object-contain p-1.5" />
                        ) : (
                          <Plane className="h-10 w-10 rounded-[10px] bg-surface-2 p-2.5 text-faint" />
                        )}
                        <div className="min-w-[10rem] flex-1">
                          <p className="text-lg font-medium tabular-nums">
                            {clock(o.segments[0].departs)} – {clock(o.segments[o.segments.length - 1].arrives)}
                            {dayShift(o) > 0 ? <sup className="text-xs text-warn">+{dayShift(o)}</sup> : null}
                          </p>
                          <p className="text-xs text-faint">
                            {o.airline} · {o.segments.map((sg) => sg.flightNumber).join(", ")}
                          </p>
                        </div>
                        <div className="text-sm text-dim">
                          <p>{duration(o.durationMins)}</p>
                          <p className="text-xs text-faint">
                            {o.stops === 0 ? "Direct" : `${o.stops} stop${o.stops > 1 ? "s" : ""} ${o.via.join(", ")}`}
                          </p>
                        </div>
                        <div className="ml-auto text-right">
                          <p className="text-xl font-medium tabular-nums">{usd(o.price * travellers, 0)}</p>
                          <p className="text-xs text-faint">{travellers > 1 ? `${travellers} adults` : "per adult"}</p>
                        </div>
                        {isSel ? (
                          <ol className="w-full space-y-2 border-t border-edge pt-3 text-sm">
                            {o.segments.map((sg, i) => (
                              <li key={i} className="flex flex-wrap justify-between gap-2">
                                <span>
                                  {sg.from} {clock(sg.departs)} → {sg.to} {clock(sg.arrives)}
                                </span>
                                <span className="text-faint">
                                  {sg.airline} {sg.flightNumber}
                                </span>
                              </li>
                            ))}
                          </ol>
                        ) : null}
                      </button>
                    </li>
                  );
                })}
              </ul>
              {offers.length > limit ? (
                <button type="button" className="btn btn-ghost mt-3 w-full" onClick={() => setLimit(limit + 15)}>
                  Show more flights
                </button>
              ) : null}
            </div>

            <div ref={panel} data-lenis-prevent className="scroll-mt-24 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto lg:overscroll-contain lg:rounded-[28px] lg:pb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <HoldPanel
                from={query.from.iata}
                to={query.to.iata}
                date={query.date}
                cabin={query.cabin}
                travellers={travellers}
                cheapest={cheapest}
                selected={selected}
                sigma={data.sigma}
                history={(data.insights?.history ?? []).map((h) => h.price)}
                hold={data.hold}
                dropHold={data.dropHold}
              />
            </div>
          </div>
        ) : null}
      </div>
      ) : null}
    </section>
  );
}

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Check, Minus, Plus } from "lucide-react";
import type { Quote } from "@/lib/quote";
import { countdown, pct, usd } from "@/lib/format";
import { BuyPanel } from "./BuyPanel";
import { PayoutDisclosure } from "./PayoutDisclosure";
import { QuoteBreakdown } from "./QuoteBreakdown";
import { SourceBadge } from "./SourceBadge";

export type FlowTerm = { id: string; tenorDays: number; expiryTs: number };

export type FlowProduct = {
  id: string;
  direction: "up" | "down";
  assetId: string;
  label: string;
  priceCurrency: string;
  sourceKind: "attested" | "simulated";
  maxSeats: number;
  tenorDays: number;
  expiryTs: number;
  /** The attested fare the ladder was built on. */
  fare: number;
};

const STEPS = ["Seats", "Review"] as const;

/**
 * Two steps: how many seats, then the price to hold them. Everything is said
 * in terms of the fare — never an abstract notional.
 */
export function LockFlow({ product, terms }: { product: FlowProduct; terms: FlowTerm[] }) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [seats, setSeats] = useState(1);
  const [termId, setTermId] = useState(product.id);

  const term = terms.find((t) => t.id === termId) ?? terms[0];

  const quote = useQuery<Quote & { error?: string }>({
    queryKey: ["quote", termId, seats],
    enabled: step === 1,
    refetchInterval: 20_000,
    queryFn: async () => {
      const res = await fetch("/api/quote", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ productId: termId, seats }),
      });
      return res.json();
    },
  });

  const q = quote.data && !quote.data.error ? quote.data : null;

  return (
    <div className="space-y-6">
      <ol className="flex items-center gap-2 text-xs">
        {STEPS.map((s, i) => (
          <li key={s} className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => i < step && setStep(i)}
              disabled={i > step}
              className={[
                "flex items-center gap-1.5",
                i === step ? "text-text" : i < step ? "text-dim hover:text-text" : "text-faint",
              ].join(" ")}
            >
              <span
                className={[
                  "flex h-4 w-4 items-center justify-center rounded-sm border text-[0.625rem]",
                  i === step ? "border-freza text-freza" : i < step ? "border-edge-strong" : "border-edge",
                ].join(" ")}
              >
                {i < step ? <Check className="h-2.5 w-2.5" /> : i + 1}
              </span>
              {s}
            </button>
            {i < STEPS.length - 1 ? <span className="text-faint">/</span> : null}
          </li>
        ))}
      </ol>

      {step === 0 ? (
        <div className="card">
          <p className="label">Today&apos;s fare</p>
          <p className="mt-1 font-mono text-3xl text-freza">{usd(product.fare)}</p>
          <p className="mt-1 text-xs text-dim">per seat, {product.label}</p>

          <p className="label mt-6">Seats</p>
          <div className="mt-2 flex items-center gap-3">
            <button
              type="button"
              aria-label="One fewer seat"
              className="btn btn-ghost h-11 w-11 p-0"
              disabled={seats <= 1}
              onClick={() => setSeats((n) => Math.max(1, n - 1))}
            >
              <Minus className="h-4 w-4" />
            </button>
            <span className="w-10 text-center font-mono text-2xl">{seats}</span>
            <button
              type="button"
              aria-label="One more seat"
              className="btn btn-ghost h-11 w-11 p-0"
              disabled={seats >= product.maxSeats}
              onClick={() => setSeats((n) => Math.min(product.maxSeats, n + 1))}
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>

          {terms.length > 1 ? (
            <>
              <p className="label mt-6">Hold for</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {terms.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTermId(t.id)}
                    className={[
                      "rounded border px-3 py-2 text-sm transition-colors",
                      termId === t.id ? "border-freza text-freza" : "border-edge text-dim hover:text-text",
                    ].join(" ")}
                  >
                    {Math.round(t.tenorDays)} days
                  </button>
                ))}
              </div>
            </>
          ) : (
            <p className="mt-6 text-sm text-dim">
              Held until 12:00 UTC on{" "}
              {new Date(term.expiryTs * 1000).toISOString().slice(0, 10)} ·{" "}
              {countdown(term.expiryTs)}
            </p>
          )}

          <button type="button" className="btn-primary mt-6 w-full" onClick={() => setStep(1)}>
            Price the hold
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {step === 1 ? (
        <>
          <div className="card">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="label">{product.direction === "down" ? "Drop protection" : "Hold"}</p>
                <p className="mt-1 font-display text-lg font-medium">
                  {usd(q?.fare ?? product.fare)} × {seats} seat{seats > 1 ? "s" : ""}
                </p>
                <p className="text-xs text-dim">
                  {product.label}, until 12:00 UTC on{" "}
                  {new Date(term.expiryTs * 1000).toISOString().slice(0, 10)}
                </p>
              </div>
              <SourceBadge kind={product.sourceKind} evidenceUri={q?.evidenceUri} />
            </div>

            <div className="mt-5">
              {quote.isLoading ? (
                <p className="text-sm text-dim">Pricing the ladder…</p>
              ) : quote.data?.error ? (
                <p className="text-sm text-warn">{quote.data.error}</p>
              ) : q ? (
                <>
                  <p className="text-sm text-dim">
                    {product.direction === "down"
                      ? "If the fare falls after you booked, you are paid the drop, in steps, down to "
                      : "If the fare rises, you are paid the difference, in steps, up to "}
                    {pct(q.capPct, 0)} {product.direction === "down" ? "below" : "above"} the fare
                    you lock. Fee {pct(q.pctOfNotional)}.
                  </p>
                  <BuyPanel quote={q} onDone={() => router.push("/positions")} />
                </>
              ) : null}
            </div>

            {q?.warnings.length ? (
              <ul className="mt-4 space-y-1 text-xs text-warn">
                {q.warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            ) : null}

            <button type="button" className="btn btn-ghost mt-5" onClick={() => setStep(0)}>
              <ArrowLeft className="h-4 w-4" />
              Back
            </button>
          </div>

          {q ? (
            <>
              <PayoutDisclosure
                rows={q.payoutTable}
                direction={q.direction}
                capPct={q.capPct}
                stepPct={q.stepPct}
                priceCurrency={product.priceCurrency}
              />
              <QuoteBreakdown quote={q} />
            </>
          ) : null}
        </>
      ) : null}

      <p className="text-xs text-faint">
        {product.direction === "down"
          ? "Freza pays cash if the fare falls. It doesn't touch your booking."
          : "Freza pays cash if the fare rises. It does not book or hold a seat — you still buy the ticket yourself."}
      </p>
    </div>
  );
}

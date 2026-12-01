"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import type { Quote } from "@/lib/quote";
import { price, pct, usd } from "@/lib/format";
import { BuyPanel } from "./BuyPanel";
import { DeliveredAmount } from "./DeliveredAmount";
import { PayoutDisclosure } from "./PayoutDisclosure";
import { PriceTicker } from "./PriceTicker";
import { QuoteBreakdown } from "./QuoteBreakdown";
import { SourceBadge } from "./SourceBadge";

export type FlowTerm = { id: string; tenorDays: number; expiryTs: number };

export type FlowProduct = {
  id: string;
  assetId: string;
  label: string;
  class: "fare" | "fx" | "crypto" | "equity";
  direction: "up" | "down";
  priceCurrency: string;
  deliveredCurrency?: string;
  sourceKind: "pyth" | "attested" | "api" | "simulated";
  minNotional: number;
  maxNotional: number;
  tenorDays: number;
};

const STEPS = ["Amount", "Term", "Review"] as const;

/**
 * Three steps, each doing one thing, state preserved between them. The old
 * version put the amount box, the term picker, the quote, the ladder and the
 * payout table on one scroll; this asks one question at a time.
 */
export function LockFlow({
  product,
  terms,
}: {
  product: FlowProduct;
  terms: FlowTerm[];
}) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [notional, setNotional] = useState(
    Math.min(Math.max(product.minNotional, product.class === "fx" ? 500 : 100), product.maxNotional),
  );
  const [termId, setTermId] = useState(product.id);

  const amountValid = notional >= product.minNotional && notional <= product.maxNotional;

  const quote = useQuery<Quote & { error?: string }>({
    queryKey: ["quote", termId, notional],
    enabled: step === 2 && amountValid,
    refetchInterval: 20_000,
    queryFn: async () => {
      const res = await fetch("/api/quote", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ productId: termId, notional }),
      });
      return res.json();
    },
  });

  const q = quote.data && !quote.data.error ? quote.data : null;
  const unit = product.class === "fx" ? "you send" : "to cover";
  const presets = useMemo(() => {
    const base = product.class === "fx" ? [200, 500, 1000, 2000] : [100, 250, 500, 1000];
    return base.filter((v) => v >= product.minNotional && v <= product.maxNotional);
  }, [product.class, product.minNotional, product.maxNotional]);

  return (
    <div className="space-y-6">
      {/* Progress: three dots, no animation theatre. */}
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
                  i === step
                    ? "border-freza text-freza"
                    : i < step
                      ? "border-edge-strong"
                      : "border-edge",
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
          <label htmlFor="notional" className="label">
            Amount {unit} (mUSDC)
          </label>
          <input
            id="notional"
            type="number"
            inputMode="decimal"
            className="mt-2 w-full rounded border border-edge bg-ink px-3 py-3 font-mono text-xl outline-none focus:border-freza"
            value={notional}
            min={product.minNotional}
            max={product.maxNotional}
            step={10}
            onChange={(e) => setNotional(Number(e.target.value))}
          />
          <div className="mt-3 flex flex-wrap gap-2">
            {presets.map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setNotional(v)}
                className={[
                  "rounded border px-3 py-1.5 font-mono text-xs transition-colors",
                  notional === v ? "border-freza text-freza" : "border-edge text-dim hover:text-text",
                ].join(" ")}
              >
                {usd(v, 0)}
              </button>
            ))}
          </div>
          {!amountValid ? (
            <p className="mt-3 text-xs text-warn">
              {usd(product.minNotional, 0)} to {usd(product.maxNotional, 0)}
            </p>
          ) : null}

          <button
            type="button"
            className="btn-primary mt-6 w-full"
            disabled={!amountValid}
            onClick={() => setStep(1)}
          >
            Continue
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {step === 1 ? (
        <div className="card">
          <p className="label">How long should the price hold?</p>
          <div className="mt-3 space-y-2">
            {terms.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTermId(t.id);
                  setStep(2);
                }}
                className={[
                  "flex w-full items-center justify-between rounded border px-4 py-3 text-left transition-colors",
                  termId === t.id ? "border-freza" : "border-edge hover:border-edge-strong",
                ].join(" ")}
              >
                <span>
                  {t.tenorDays >= 1
                    ? `${Math.round(t.tenorDays)} days`
                    : `${Math.round(t.tenorDays * 24 * 60)} minutes`}
                </span>
                <ArrowRight className="h-4 w-4 text-faint" />
              </button>
            ))}
          </div>
          <button type="button" className="btn btn-ghost mt-6" onClick={() => setStep(0)}>
            <ArrowLeft className="h-4 w-4" />
            Back
          </button>
        </div>
      ) : null}

      {step === 2 ? (
        <>
          <div className="card">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="label">Freezing</p>
                <p className="mt-1 font-display text-lg font-semibold">{product.label}</p>
                <div className="mt-2">
                  <PriceTicker assetId={product.assetId} />
                </div>
              </div>
              <SourceBadge kind={product.sourceKind} evidenceUri={q?.evidenceUri} />
            </div>

            {q?.deliveredNow ? (
              <div className="mt-5">
                <DeliveredAmount
                  usdSent={q.notional}
                  rate={q.spot}
                  currency={q.deliveredNow.currency}
                />
              </div>
            ) : (
              <div className="mt-5 rounded border border-edge bg-surface-2 p-4">
                <p className="label">Price held at</p>
                <p className="mt-1 font-mono text-2xl text-freza">
                  {q ? price(q.spot, product.priceCurrency) : "—"}
                </p>
              </div>
            )}

            <div className="mt-5">
              {quote.isLoading ? (
                <p className="text-sm text-dim">Pricing the ladder…</p>
              ) : quote.data?.error ? (
                <p className="text-sm text-warn">{quote.data.error}</p>
              ) : q ? (
                <>
                  <p className="text-sm text-dim">
                    {pct(q.pctOfNotional)} of {usd(q.notional, 0)} · {Math.round(q.tenorDays)} days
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

            <button type="button" className="btn btn-ghost mt-5" onClick={() => setStep(1)}>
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
    </div>
  );
}

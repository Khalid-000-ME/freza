import type { ReactNode } from "react";
import { Phi, bookingCurveDrift } from "@/lib/pricing";

/*
 * Illustrations for the deck. Plain SVG drawn from real numbers passed in by
 * the page (prices, strikes, probabilities), in the app's colours.
 */

const fmt = (n: number, dp = 0) => `$${n.toFixed(dp)}`;

/** A route's daily fare, with one 14-day hold and its five steps drawn on top. */
export function FareLine({
  points,
  holdFrom,
  strikes,
  w = 900,
  h = 420,
}: {
  points: { t: number; price: number }[];
  holdFrom: number;
  strikes: number[];
  w?: number;
  h?: number;
}) {
  const pad = { l: 64, r: 24, t: 20, b: 40 };
  const prices = points.map((p) => p.price);
  const lo = Math.min(...prices, ...strikes) * 0.92;
  const hi = Math.max(...prices, ...strikes) * 1.04;
  const x = (i: number) => pad.l + (i / (points.length - 1)) * (w - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - (v - lo) / (hi - lo)) * (h - pad.t - pad.b);
  const path = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.price).toFixed(1)}`).join("");
  const holdTo = Math.min(points.length - 1, holdFrom + 14);
  const ticks = [lo, (lo + hi) / 2, hi].map((v) => Math.round(v));
  const day = (t: number) => new Date(t * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-auto w-full" role="img" aria-label="Daily fare with a 14-day hold">
      <rect x={x(holdFrom)} y={pad.t} width={x(holdTo) - x(holdFrom)} height={h - pad.t - pad.b} fill="var(--freza)" opacity={0.08} />
      {strikes.map((k, i) => (
        <g key={k}>
          <line x1={x(holdFrom)} x2={x(holdTo)} y1={y(k)} y2={y(k)} stroke="var(--freza)" strokeOpacity={0.35 + i * 0.12} strokeDasharray="4 5" />
          <text x={x(holdTo) + 6} y={y(k) + 4} fill="var(--freza)" fontSize={12} fontFamily="var(--font-code)">
            {fmt(k)}
          </text>
        </g>
      ))}
      {ticks.map((v) => (
        <g key={v}>
          <line x1={pad.l} x2={w - pad.r} y1={y(v)} y2={y(v)} stroke="var(--edge)" />
          <text x={pad.l - 10} y={y(v) + 4} textAnchor="end" fill="var(--text-faint)" fontSize={13} fontFamily="var(--font-code)">
            {fmt(v)}
          </text>
        </g>
      ))}
      <path d={path} fill="none" stroke="var(--text)" strokeWidth={2.2} strokeLinejoin="round" />
      <circle cx={x(holdFrom)} cy={y(points[holdFrom].price)} r={5} fill="var(--freza)" />
      <text x={x(holdFrom) + 4} y={h - 14} fill="var(--freza)" fontSize={13} fontFamily="var(--font-code)">
        freeze · 14 days
      </text>
      <text x={pad.l} y={h - 14} fill="var(--text-faint)" fontSize={13} fontFamily="var(--font-code)">
        {day(points[0].t)}
      </text>
      <text x={w - pad.r} y={h - 14} textAnchor="end" fill="var(--text-faint)" fontSize={13} fontFamily="var(--font-code)">
        {day(points[points.length - 1].t)}
      </text>
    </svg>
  );
}

/** The ladder: five binary markets, each bar its chance of paying, with the step levels rising beneath. */
export function LadderStairs({ spot, rungs }: { spot: number; rungs: { strike: number; digital: number; cost: number }[] }) {
  const w = 760;
  const h = 340;
  const top = 44;
  const base = h - 70;
  const colW = w / rungs.length;
  const track = base - top;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-auto w-full" role="img" aria-label="Five binary markets, one per step">
      {rungs.map((r, i) => {
        const fill = r.digital * track;
        const cx = i * colW + colW / 2;
        return (
          <g key={r.strike}>
            <rect x={i * colW + 18} y={top} width={colW - 36} height={track} rx={16} fill="var(--surface)" stroke="var(--edge)" />
            <rect x={i * colW + 18} y={base - fill} width={colW - 36} height={fill} rx={16} fill="var(--freza)" opacity={0.92 - i * 0.13} />
            <text x={cx} y={base - fill - 12} textAnchor="middle" fill="var(--text)" fontSize={24} fontWeight={500}>
              {(r.digital * 100).toFixed(0)}%
            </text>
            <text x={cx} y={h - 40} textAnchor="middle" fill="var(--text)" fontSize={17} fontFamily="var(--font-code)">
              ≥ {fmt(r.strike)}
            </text>
            <text x={cx} y={h - 16} textAnchor="middle" fill="var(--text-faint)" fontSize={13} fontFamily="var(--font-code)">
              +{(((r.strike - spot) / spot) * 100).toFixed(1)}%
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** pm-AMM: price = Φ((y−x) / L√(T−t)). The same reserves give a sharper price as expiry nears. */
export function PmAmmCurves({ w = 760, h = 400 }: { w?: number; h?: number }) {
  const pad = { l: 56, r: 20, t: 16, b: 44 };
  const xs = Array.from({ length: 121 }, (_, i) => -3 + (i / 120) * 6);
  const X = (v: number) => pad.l + ((v + 3) / 6) * (w - pad.l - pad.r);
  const Y = (p: number) => pad.t + (1 - p) * (h - pad.t - pad.b);
  const curves = [
    { days: 14, label: "14 days left", op: 0.35 },
    { days: 4, label: "4 days", op: 0.6 },
    { days: 0.5, label: "12 hours", op: 1 },
  ];
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-auto w-full" role="img" aria-label="pm-AMM price against reserve imbalance">
      {[0, 0.5, 1].map((p) => (
        <g key={p}>
          <line x1={pad.l} x2={w - pad.r} y1={Y(p)} y2={Y(p)} stroke="var(--edge)" />
          <text x={pad.l - 10} y={Y(p) + 4} textAnchor="end" fill="var(--text-faint)" fontSize={13} fontFamily="var(--font-code)">
            {p.toFixed(1)}
          </text>
        </g>
      ))}
      {curves.map((c) => {
        const s = Math.sqrt(c.days / 14);
        const d = xs.map((v, i) => `${i ? "L" : "M"}${X(v).toFixed(1)},${Y(Phi(v / s)).toFixed(1)}`).join("");
        return <path key={c.days} d={d} fill="none" stroke="var(--text)" strokeOpacity={c.op} strokeWidth={2.4} />;
      })}
      {curves.map((c, i) => (
        <g key={c.label}>
          <line x1={w - 190} x2={w - 160} y1={Y(0.32) + i * 24} y2={Y(0.32) + i * 24} stroke="var(--text)" strokeOpacity={c.op} strokeWidth={2.4} />
          <text x={w - 150} y={Y(0.32) + i * 24 + 5} fill="var(--text-dim)" fontSize={14}>
            {c.label}
          </text>
        </g>
      ))}
      <text x={(pad.l + w - pad.r) / 2} y={h - 10} textAnchor="middle" fill="var(--text-faint)" fontSize={13} fontFamily="var(--font-code)">
        reserve imbalance  (y − x) / L√(T−t₀)
      </text>
    </svg>
  );
}

/** Expected log-rise of fares by days before departure: the booking curve priced into holds. */
export function BookingCurve({ w = 620, h = 300 }: { w?: number; h?: number }) {
  const pad = { l: 52, r: 16, t: 16, b: 40 };
  const days = Array.from({ length: 36 }, (_, i) => 35 - i);
  const rise = days.map((d) => Math.exp(bookingCurveDrift(35, d)) - 1);
  const X = (d: number) => pad.l + ((35 - d) / 35) * (w - pad.l - pad.r);
  const Y = (r: number) => pad.t + (1 - r / 1.05) * (h - pad.t - pad.b);
  const path = days.map((d, i) => `${i ? "L" : "M"}${X(d).toFixed(1)},${Y(rise[i]).toFixed(1)}`).join("");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-auto w-full" role="img" aria-label="Fares climb in the last three weeks">
      {[0, 0.5, 1].map((r) => (
        <g key={r}>
          <line x1={pad.l} x2={w - pad.r} y1={Y(r)} y2={Y(r)} stroke="var(--edge)" />
          <text x={pad.l - 8} y={Y(r) + 4} textAnchor="end" fill="var(--text-faint)" fontSize={12} fontFamily="var(--font-code)">
            +{(r * 100).toFixed(0)}%
          </text>
        </g>
      ))}
      {[21, 14, 7, 3].map((d) => (
        <g key={d}>
          <line x1={X(d)} x2={X(d)} y1={pad.t} y2={h - pad.b} stroke="var(--edge-strong)" strokeDasharray="3 5" />
          <text x={X(d)} y={h - 16} textAnchor="middle" fill="var(--text-faint)" fontSize={12} fontFamily="var(--font-code)">
            {d}d
          </text>
        </g>
      ))}
      <path d={`${path}L${X(0)},${Y(0)}L${X(35)},${Y(0)}Z`} fill="var(--warn)" opacity={0.08} />
      <path d={path} fill="none" stroke="var(--warn)" strokeWidth={2.4} />
      <text x={X(0)} y={pad.t + 10} textAnchor="end" fill="var(--text-faint)" fontSize={12} fontFamily="var(--font-code)">
        departure →
      </text>
    </svg>
  );
}

/** Horizontal bars, for comparisons. */
export function Bars({ rows, max, unit = "" }: { rows: { label: string; value: number; tone?: "up" | "down" | "freza" | "dim"; note?: string }[]; max: number; unit?: string }) {
  const color = { up: "bg-up", down: "bg-down", freza: "bg-freza", dim: "bg-edge-strong" } as const;
  return (
    <div className="space-y-5">
      {rows.map((r) => (
        <div key={r.label}>
          <div className="flex items-baseline justify-between text-[17px]">
            <span className="text-dim">{r.label}</span>
            <span className="font-medium tabular-nums">
              {r.value}
              {unit}
              {r.note ? <span className="ml-2 text-[14px] font-normal text-faint">{r.note}</span> : null}
            </span>
          </div>
          <div className="mt-2 h-3 rounded-full bg-surface">
            <div className={`h-full rounded-full ${color[r.tone ?? "dim"]}`} style={{ width: `${Math.min(100, (r.value / max) * 100)}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

/** A sequence diagram: actors across the top, messages down the page. */
export function Sequence({
  actors,
  steps,
  h = 520,
  w = 1460,
}: {
  w?: number;
  actors: string[];
  steps: { from: number; to: number; label: string; note?: string; tone?: "freza" | "up" | "warn" }[];
  h?: number;
}) {
  const colX = (i: number) => 100 + (i * (w - 200)) / (actors.length - 1);
  const rowY = (i: number) => 96 + i * ((h - 130) / Math.max(steps.length - 1, 1));
  const tone = { freza: "var(--freza)", up: "var(--up)", warn: "var(--warn)" } as const;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-auto w-full" role="img" aria-label="Sequence diagram">
      <defs>
        {(["text", "freza", "up", "warn"] as const).map((k) => (
          <marker key={k} id={`arrow-${k}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" fill={k === "text" ? "var(--text-dim)" : `var(--${k})`} />
          </marker>
        ))}
      </defs>
      {actors.map((a, i) => (
        <g key={a}>
          <line x1={colX(i)} x2={colX(i)} y1={56} y2={h - 10} stroke="var(--edge-strong)" strokeDasharray="2 6" />
          <rect x={colX(i) - 92} y={8} width={184} height={44} rx={22} fill="var(--surface-2)" stroke="var(--edge-strong)" />
          <text x={colX(i)} y={36} textAnchor="middle" fill="var(--text)" fontSize={17} fontWeight={500}>
            {a}
          </text>
        </g>
      ))}
      {steps.map((s, i) => {
        const y = rowY(i);
        const c = s.tone ? tone[s.tone] : "var(--text-dim)";
        const self = s.from === s.to;
        const x1 = colX(s.from);
        const x2 = colX(s.to);
        return (
          <g key={i}>
            {self ? (
              <path d={`M${x1},${y - 10} h44 v20 h-40`} fill="none" stroke={c} strokeWidth={1.8} markerEnd={`url(#arrow-${s.tone ?? "text"})`} />
            ) : (
              <line x1={x1} x2={x2 + (x2 > x1 ? -6 : 6)} y1={y} y2={y} stroke={c} strokeWidth={1.8} markerEnd={`url(#arrow-${s.tone ?? "text"})`} />
            )}
            <text
              x={self ? x1 + 56 : (x1 + x2) / 2}
              y={self ? y + 5 : y - 10}
              textAnchor={self ? "start" : "middle"}
              fill="var(--text)"
              fontSize={16}
            >
              {s.label}
            </text>
            {s.note ? (
              <text x={self ? x1 + 56 : (x1 + x2) / 2} y={self ? y + 25 : y + 20} textAnchor={self ? "start" : "middle"} fill="var(--text-faint)" fontSize={13} fontFamily="var(--font-code)">
                {s.note}
              </text>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}

/** A labelled box for architecture and pipeline diagrams. */
export function Node({ title, sub, tone, className = "" }: { title: ReactNode; sub?: ReactNode; tone?: "freza" | "warn" | "up"; className?: string }) {
  const ring = tone === "freza" ? "border-freza/60" : tone === "warn" ? "border-warn/60" : tone === "up" ? "border-up/60" : "border-edge-strong";
  return (
    <div className={`rounded-2xl border ${ring} bg-surface-2 px-5 py-4 ${className}`}>
      <p className="text-[18px] font-medium leading-tight">{title}</p>
      {sub ? <p className="mt-1.5 font-code text-[12.5px] leading-[1.55] text-faint">{sub}</p> : null}
    </div>
  );
}

/** A right-pointing connector between pipeline nodes. */
export function Arrow({ label }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center px-1 text-faint">
      {label ? <span className="mb-1 font-code text-[11px] uppercase tracking-[0.16em]">{label}</span> : null}
      <svg width="44" height="14" viewBox="0 0 44 14" aria-hidden>
        <path d="M0 7 H38 M32 1 L40 7 L32 13" fill="none" stroke="currentColor" strokeWidth="1.6" />
      </svg>
    </div>
  );
}

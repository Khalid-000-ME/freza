import type { ReactNode } from "react";

/*
 * Architecture and sequence diagrams for the technical deck: soft panels with
 * mono headers, three kinds of box (filled, outlined, and the key part shown
 * inverted), orthogonal wires with solid arrowheads, and a legend.
 */

type Kind = "fill" | "line" | "key" | "ghost";

function Box({ x, y, w, h, title, sub, kind = "fill" }: { x: number; y: number; w: number; h: number; title: ReactNode; sub?: ReactNode; kind?: Kind }) {
  const cls = {
    fill: "bg-surface-2 border-transparent text-text",
    line: "bg-ink border-edge-strong text-text",
    key: "bg-text border-transparent text-ink",
    ghost: "bg-transparent border-dashed border-edge-strong text-text",
  }[kind];
  return (
    <div className={`absolute flex flex-col justify-center rounded-[18px] border-[1.5px] px-6 ${cls}`} style={{ left: x, top: y, width: w, height: h }}>
      <p className="text-[22px] font-medium leading-tight tracking-[-0.01em]">{title}</p>
      {sub ? <p className={`mt-2 font-code text-[14px] ${kind === "key" ? "text-ink/70" : "text-dim"}`}>{sub}</p> : null}
    </div>
  );
}

function Panel({ x, y, w, h, label }: { x: number; y: number; w: number; h: number; label: string }) {
  return (
    <div className="absolute rounded-[28px] bg-surface/70" style={{ left: x, top: y, width: w, height: h }}>
      <p className="absolute left-7 top-5 font-code text-[13px] font-medium uppercase tracking-[0.12em] text-faint">{label}</p>
    </div>
  );
}

const TONE = { blue: "var(--freza)", white: "var(--text)", grey: "var(--text-faint)" } as const;
type Tone = keyof typeof TONE;

function Defs() {
  return (
    <defs>
      {(Object.keys(TONE) as Tone[]).map((k) => (
        <marker key={k} id={`bp-${k}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" fill={TONE[k]} />
        </marker>
      ))}
    </defs>
  );
}

function Wire({ d, tone = "white", dashed = false, w = 2.5 }: { d: string; tone?: Tone; dashed?: boolean; w?: number }) {
  return <path d={d} fill="none" stroke={TONE[tone]} strokeWidth={w} strokeDasharray={dashed ? "7 6" : undefined} markerEnd={`url(#bp-${tone})`} />;
}

function Legend({ items }: { items: { tone: Tone; dashed?: boolean; label: string }[] }) {
  return (
    <div className="flex items-center gap-8 font-code text-[14px] text-dim">
      {items.map((it) => (
        <span key={it.label} className="flex items-center gap-3">
          <svg width="34" height="6" aria-hidden>
            <line x1="0" x2="34" y1="3" y2="3" stroke={TONE[it.tone]} strokeWidth="3" strokeDasharray={it.dashed ? "6 5" : undefined} />
          </svg>
          {it.label}
        </span>
      ))}
    </div>
  );
}

/** Freza's architecture on a 1472×690 canvas. */
export function ArchBlueprint() {
  const W = 1472;
  const H = 690;
  return (
    <div className="relative" style={{ width: W, height: H }}>
      <Panel x={0} y={0} w={340} h={H} label="Traveller · browser" />
      <Panel x={370} y={0} w={720} h={410} label="Freza server" />
      <Panel x={370} y={440} w={720} h={250} label="Solana · pm-AMM" />
      <Panel x={1120} y={0} w={352} h={300} label="Fare sources" />
      <Panel x={1120} y={330} w={352} h={360} label="Settlement" />

      <svg className="pointer-events-none absolute inset-0" width={W} height={H}>
        <Defs />
        {/* traveller → pricing */}
        <Wire d="M320,125 H588" tone="blue" />
        {/* pricing → its four parts */}
        <Wire d="M730,170 V205 H468 V238" />
        <Wire d="M730,205 H643 V238" />
        <Wire d="M730,205 H818 V238" />
        <Wire d="M730,205 H993 V238" />
        {/* wallet → markets: the freeze, five swaps */}
        <Wire d="M320,270 H352 V550 H414" tone="blue" />
        {/* desk → book: payout in the same transaction */}
        <Wire d="M643,336 V378 H362 V610 H324" tone="blue" />
        {/* fares → pricing */}
        <Wire d="M1140,125 H876" tone="grey" dashed />
        {/* fares → settlement reading */}
        <Wire d="M1296,262 V398" tone="grey" dashed />
        {/* reading → keeper */}
        <Wire d="M1140,450 H1106 V290 H1075" tone="grey" dashed />
        {/* keeper → markets: resolve ×5 */}
        <Wire d="M993,336 V420 H560 V508" />
        {/* rebalancer → markets */}
        <Wire d="M818,336 V470 H680 V508" tone="grey" />
      </svg>

      <Box x={20} y={70} w={300} h={110} title="Search & freeze" sub="real Google fares" />
      <Box x={20} y={215} w={300} h={110} title="Burner wallet" sub="signs every swap" />
      <Box x={20} y={555} w={300} h={110} title="Book & get paid" sub="one transaction" kind="line" />

      <Box x={590} y={70} w={284} h={100} title="Pricing engine" sub="lib/pricing-core.cjs" kind="key" />
      <Box x={395} y={240} w={146} h={96} title="Quote" sub="fee · table" kind="line" />
      <Box x={570} y={240} w={146} h={96} title="Desk" sub="buys cover" kind="line" />
      <Box x={745} y={240} w={146} h={96} title="Rebalance" sub="hourly" kind="line" />
      <Box x={920} y={240} w={146} h={96} title="Keeper" sub="settles" kind="line" />

      <Box x={416} y={510} w={300} h={110} title="5 markets per freeze" sub="createMarket · swap" kind="key" />
      <Box x={746} y={510} w={320} h={110} title="mUSDC" sub="1 winning YES = 1 mUSDC" />

      <Box x={1140} y={60} w={312} h={110} title="Google Flights" sub="one search a route a day" />
      <Box x={1140} y={190} w={312} h={72} title={<span className="text-[18px]">More sources</span>} kind="ghost" />
      <Box x={1140} y={400} w={312} h={110} title="12:00 UTC reading" sub="SHA-256 · Ed25519" />
      <Box x={1140} y={540} w={312} h={110} title="Median → resolve" sub="refund if none in 24 h" kind="line" />

      <p className="absolute bottom-[-34px] left-[392px] font-code text-[14px] text-faint">prices: lib/pricing-core.cjs, one engine for app, keeper and tests</p>
    </div>
  );
}

export const ARCH_LEGEND = (
  <Legend
    items={[
      { tone: "blue", label: "the traveller's path" },
      { tone: "white", label: "Freza control" },
      { tone: "grey", dashed: true, label: "fare readings" },
    ]}
  />
);

/** Freeze → book → settle as a sequence: who signs, and what moves. */
export function SeqBlueprint() {
  const W = 1472;
  const H = 610;
  const actors = ["Traveller", "Freza server", "pm-AMM markets", "Desk wallet"];
  const key = 2;
  const col = (i: number) => 150 + i * ((W - 300) / (actors.length - 1));
  const steps: { from: number; to: number; label: string; money?: boolean }[] = [
    { from: 0, to: 1, label: "1 · quote: fee and payout table" },
    { from: 0, to: 2, label: "2 · swap USDC → YES, ×5", money: true },
    { from: 0, to: 1, label: "3 · book: sign the desk's offer" },
    { from: 1, to: 3, label: "4 · check the offer, desk co-signs" },
    { from: 0, to: 3, label: "5 · YES cover → desk", money: true },
    { from: 3, to: 0, label: "5 · mUSDC payout, same tx", money: true },
    { from: 1, to: 2, label: "6 · resolveMarket ×5 at 12:00 UTC" },
    { from: 2, to: 3, label: "7 · claimWinnings: 1 YES → 1 mUSDC", money: true },
  ];
  const rowY = (i: number) => 140 + i * 58;
  return (
    <div className="relative" style={{ width: W, height: H }}>
      <svg className="absolute inset-0" width={W} height={H}>
        <defs>
          <marker id="sq-money" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" fill="var(--text)" />
          </marker>
          <marker id="sq-call" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" fill="var(--text-faint)" />
          </marker>
        </defs>
        {actors.map((a, i) => (
          <line
            key={a}
            x1={col(i)}
            x2={col(i)}
            y1={64}
            y2={H - 10}
            stroke={i === key ? "var(--text)" : "var(--edge-strong)"}
            strokeWidth={i === key ? 3 : 1.5}
            strokeDasharray={i === key ? undefined : "5 6"}
          />
        ))}
        {steps.map((s, i) => {
          const y = rowY(i);
          const x1 = col(s.from) + (s.to > s.from ? 8 : -8);
          const x2 = col(s.to) + (s.to > s.from ? -10 : 10);
          return (
            <g key={i}>
              <line
                x1={x1}
                x2={x2}
                y1={y}
                y2={y}
                stroke={s.money ? "var(--text)" : "var(--text-faint)"}
                strokeWidth={s.money ? 5 : 2.5}
                strokeDasharray={s.money ? undefined : "9 7"}
                markerEnd={`url(#${s.money ? "sq-money" : "sq-call"})`}
              />
              <text x={(x1 + x2) / 2} y={y - 12} textAnchor="middle" fill="var(--text)" fontSize={17} fontFamily="var(--font-code)">
                {s.label}
              </text>
            </g>
          );
        })}
      </svg>
      {actors.map((a, i) => (
        <div
          key={a}
          className={`absolute flex h-[58px] w-[250px] -translate-x-1/2 items-center justify-center rounded-[16px] text-[21px] ${
            i === key ? "bg-text text-ink" : "bg-surface-2 text-text"
          }`}
          style={{ left: col(i), top: 0 }}
        >
          {a}
        </div>
      ))}
    </div>
  );
}

export const SEQ_LEGEND = (
  <div className="flex items-center gap-8 font-code text-[14px] text-dim">
    <span className="flex items-center gap-3">
      <svg width="34" height="6" aria-hidden>
        <line x1="0" x2="34" y1="3" y2="3" stroke="var(--text-faint)" strokeWidth="2.5" strokeDasharray="6 5" />
      </svg>
      signed call
    </span>
    <span className="flex items-center gap-3">
      <svg width="34" height="8" aria-hidden>
        <line x1="0" x2="34" y1="4" y2="4" stroke="var(--text)" strokeWidth="5" />
      </svg>
      money moves
    </span>
  </div>
);

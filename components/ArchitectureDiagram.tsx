import type { ReactNode } from "react";

/*
 * Freza's architecture on a fixed 1600×1000 canvas, drawn with the app's own
 * cards, eyebrows and tags. Rendered at /architecture (and captured to
 * docs/architecture.png for the README) and on the deck's architecture slide.
 */

export const ARCH_W = 1600;
export const ARCH_H = 1100;

type Box = { x: number; y: number; w: number; h: number };

function Panel({ box, eyebrow, accent, children }: { box: Box; eyebrow: string; accent?: string; children: ReactNode }) {
  return (
    <div
      className="absolute rounded-[28px] border bg-surface p-6"
      style={{ left: box.x, top: box.y, width: box.w, height: box.h, borderColor: accent ? `color-mix(in srgb, ${accent} 45%, transparent)` : "var(--edge)" }}
    >
      <p className="eyebrow" style={accent ? { color: accent } : undefined}>
        {eyebrow}
      </p>
      <div className="mt-4 space-y-3">{children}</div>
    </div>
  );
}

function Part({ title, sub, tags, accent }: { title: string; sub?: string; tags?: string[]; accent?: string }) {
  return (
    <div
      className="rounded-[20px] border bg-surface-2 px-5 py-4"
      style={{ borderColor: accent ? `color-mix(in srgb, ${accent} 55%, transparent)` : "var(--edge)" }}
    >
      <p className="text-[19px] font-medium leading-tight">{title}</p>
      {sub ? <p className="mt-1 font-code text-[12.5px] leading-[1.55] text-faint">{sub}</p> : null}
      {tags ? (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {tags.map((t) => (
            <span key={t} className="tag text-dim">
              {t}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** The five steps of a ladder, as the app draws a hold's steps. */
function Steps({ label, tone, signs }: { label: string; tone: string; signs: string[] }) {
  return (
    <div className="rounded-[20px] border border-edge bg-surface-2 px-5 py-4">
      <div className="flex items-baseline justify-between">
        <p className="text-[17px] font-medium">{label}</p>
        <p className="font-code text-[12px] text-faint">5 binary markets</p>
      </div>
      <div className="mt-3 grid grid-cols-5 gap-1.5">
        {signs.map((s, i) => (
          <div key={s} className="rounded-lg py-2 text-center font-code text-[11.5px]" style={{ background: `color-mix(in srgb, ${tone} ${38 - i * 6}%, transparent)` }}>
            {s}
          </div>
        ))}
      </div>
    </div>
  );
}

/** A connector with a pill label, in the style of the app's tags. */
function Wire({ d, label, at, tone = "var(--text-dim)" }: { d: string; label: string; at: [number, number]; tone?: string }) {
  return (
    <g>
      <path d={d} fill="none" stroke={tone} strokeWidth={1.8} strokeDasharray="1 0" markerEnd="url(#arch-arrow)" style={{ color: tone }} />
      <foreignObject x={at[0] - 170} y={at[1] - 15} width={340} height={30}>
        <div className="flex h-full items-center justify-center">
          <span className="rounded-full border border-edge-strong bg-ink px-3 py-[3px] font-code text-[12px] text-dim">{label}</span>
        </div>
      </foreignObject>
    </g>
  );
}

const BROWSER: Box = { x: 40, y: 120, w: 380, h: 500 };
const SERVER: Box = { x: 560, y: 120, w: 480, h: 700 };
const CHAIN: Box = { x: 1180, y: 120, w: 380, h: 700 };
const FARES: Box = { x: 40, y: 660, w: 380, h: 200 };
const KEEPER: Box = { x: 560, y: 880, w: 1000, h: 190 };

export function ArchitectureDiagram() {
  return (
    <div className="relative bg-ink text-text" style={{ width: ARCH_W, height: ARCH_H }}>
      <svg className="pointer-events-none absolute inset-0" width={ARCH_W} height={ARCH_H} aria-hidden>
        <defs>
          <marker id="arch-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" fill="context-stroke" />
          </marker>
        </defs>
        {/* Browser → server: quotes and the desk's offer */}
        <Wire d={`M${BROWSER.x + BROWSER.w},260 H${SERVER.x - 6}`} label="quote · offer" at={[490, 232]} />
        {/* Browser → chain: the freeze itself, five swaps signed in the browser */}
        <Wire
          d={`M${BROWSER.x + BROWSER.w / 2},${BROWSER.y} V64 H${CHAIN.x + CHAIN.w / 2} V${CHAIN.y - 6}`}
          label="freeze: 5 swaps, signed in the browser"
          at={[800, 64]}
          tone="var(--freza)"
        />
        {/* Server → chain: payout at booking */}
        <Wire d={`M${SERVER.x + SERVER.w},520 H${CHAIN.x - 6}`} label="payout tx" at={[1110, 492]} tone="var(--up)" />
        {/* Fares → server */}
        <Wire d={`M${FARES.x + FARES.w},760 H${SERVER.x - 6}`} label="live fares" at={[490, 732]} />
        {/* Fares → keeper: the settlement reading */}
        <Wire d={`M${FARES.x + FARES.w / 2},${FARES.y + FARES.h} V975 H${KEEPER.x - 6}`} label="12:00 UTC reading" at={[230, 930]} tone="var(--warn)" />
        {/* Keeper → chain: settle and rebalance */}
        <Wire d={`M${CHAIN.x + CHAIN.w / 2},${KEEPER.y} V${CHAIN.y + CHAIN.h + 6}`} label="resolve ×5 · rebalance" at={[1370, 850]} tone="var(--warn)" />
      </svg>

      <Panel box={BROWSER} eyebrow="Traveller · browser">
        <Part title="Freza app" sub="Next.js 15 · React · Tailwind" tags={["Search", "Freeze", "My holds", "Book", "Tickets"]} />
        <Part title="Burner wallet" sub="no install · key saved as a file · signs every swap" />
        <Part title="Buy planner" sub="lib/buy.cjs · one transaction per step, sized by compute" />
      </Panel>

      <Panel box={SERVER} eyebrow="Freza server">
        <Part
          title="Pricing engine"
          sub="lib/pricing-core.cjs · digital per step · measured σ · booking-curve drift"
          tags={["shared with keeper", "106 tests"]}
          accent="var(--freza)"
        />
        <Part title="Quotes" sub="/api/quote · fee, payout table, 15% guard" />
        <Part title="Booking desk" sub="/api/book → /api/book/send · market price less cut" tags={["daily limit", "per flight", "ledger"]} />
        <Part title="Fares" sub="one live search per route a day · saved searches" />
        <Part title="Rebalancer" sub="/api/rebalance · back to fair value, on a budget" />
      </Panel>

      <Panel box={CHAIN} eyebrow="Solana · pm-AMM" accent="var(--up)">
        <Steps label="Freeze" tone="var(--up)" signs={["+2.5%", "+7.5%", "+12.5%", "+17.5%", "+22.5%"]} />
        <Steps label="Drop cover" tone="var(--down)" signs={["−2.5%", "−7.5%", "−12.5%", "−17.5%", "−22.5%"]} />
        <Part title="mUSDC" sub="each winning YES pays 1 mUSDC" />
        <Part title="Desk wallet" sub="buys cover at booking · holds to settlement" />
      </Panel>

      <Panel box={FARES} eyebrow="Fare sources">
        <Part title="Google Flights" sub="via SerpApi · fixed query: route, date, cabin, 1 adult, cheapest" />
      </Panel>

      <div
        className="absolute rounded-[28px] border bg-surface p-6"
        style={{ left: KEEPER.x, top: KEEPER.y, width: KEEPER.w, height: KEEPER.h, borderColor: "color-mix(in srgb, var(--warn) 45%, transparent)" }}
      >
        <p className="eyebrow" style={{ color: "var(--warn)" }}>
          Keeper
        </p>
        <div className="mt-4 grid grid-cols-4 gap-3">
          <Part title="Signed readings" sub="archive · SHA-256 · Ed25519" />
          <Part title="settle-auto" sub="every 10 min · median of sources" />
          <Part title="rebalance" sub="hourly" />
          <Part title="record-fares" sub="daily history" />
        </div>
      </div>
    </div>
  );
}

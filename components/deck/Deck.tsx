"use client";

import { Logo } from "@/components/Logo";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

/*
 * A slide deck on a fixed 1600×900 stage, scaled to fit the window.
 * ← → (or space, or click the edges) to move, F for full screen, number keys jump.
 * The slide is kept in the URL hash so a reload stays put.
 */
const W = 1600;
const H = 900;

export function Deck({ slides, label = "technical deck", mark = false }: { slides: { title: string; body: ReactNode }[]; label?: string; mark?: boolean }) {
  const [i, setI] = useState(0);
  const [scale, setScale] = useState(1);
  const root = useRef<HTMLDivElement>(null);
  const n = slides.length;

  const go = useCallback(
    (to: number) => {
      const next = Math.max(0, Math.min(n - 1, to));
      setI(next);
      history.replaceState(null, "", `#${next + 1}`);
    },
    [n],
  );

  useEffect(() => {
    const fromHash = Number(location.hash.slice(1));
    if (fromHash >= 1 && fromHash <= n) setI(fromHash - 1);
    const fit = () => setScale(Math.min(window.innerWidth / W, window.innerHeight / H));
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [n]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (["ArrowRight", "PageDown", " "].includes(e.key)) go(i + 1);
      else if (["ArrowLeft", "PageUp"].includes(e.key)) go(i - 1);
      else if (e.key === "Home") go(0);
      else if (e.key === "End") go(n - 1);
      else if (e.key === "f" || e.key === "F") {
        if (document.fullscreenElement) document.exitFullscreen();
        else root.current?.requestFullscreen();
      } else if (/^[1-9]$/.test(e.key)) go(Number(e.key) - 1);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [go, i, n]);

  return (
    <div ref={root} className="fixed inset-0 z-[200] flex items-center justify-center overflow-hidden bg-black text-text">
      {/* Scaled with zoom, not a transform: zoom resizes the layout box, so flex centres
          it exactly, and Chrome draws SVG text in place (under a scale() it drifts). */}
      <div className="relative shrink-0 overflow-hidden bg-ink" style={{ width: W, height: H, zoom: scale }}>
        {slides.map((s, k) => (
          <section
            key={k}
            aria-hidden={k !== i}
            aria-label={s.title}
            className="absolute inset-0 transition-[opacity,transform] duration-500 ease-out"
            style={{
              opacity: k === i ? 1 : 0,
              transform: `translateX(${(k - i) * 24}px)`,
              pointerEvents: k === i ? "auto" : "none",
            }}
          >
            {Math.abs(k - i) <= 1 ? s.body : null}
          </section>
        ))}

        {/* Pitch: the mark top right on every slide but the title. */}
        {mark && i > 0 && i < n - 1 ? (
          <div className="pointer-events-none absolute right-16 top-14 flex items-center gap-3">
            <Logo className="h-14 w-14 rounded-[14px] shadow-[0_0_48px_rgba(56,189,248,0.35)] ring-1 ring-white/20" />
            <span className="text-[30px] font-medium tracking-[-0.03em]">Freza</span>
          </div>
        ) : null}

        {/* Footer: wordmark, slide title, counter, progress. The pitch shows only the bar. */}
        {mark ? null : <div className="pointer-events-none absolute inset-x-16 bottom-8 flex items-center justify-between font-code text-[13px] uppercase tracking-[0.18em] text-faint">
          <span className="flex items-center gap-3">
            {mark ? <Logo className="h-8 w-8 rounded-[8px] ring-1 ring-white/20" /> : null}
            <span>
              {mark ? <span className="text-[16px] font-medium normal-case tracking-[-0.01em] text-text">Freza</span> : "Freza"} · {label}
            </span>
          </span>
          <span className="normal-case tracking-normal">{slides[i]?.title}</span>
          <span className="tabular-nums">
            {String(i + 1).padStart(2, "0")} / {String(n).padStart(2, "0")}
          </span>
        </div>}
        <div className="absolute inset-x-0 bottom-0 h-[3px] bg-edge">
          <div className="h-full bg-text transition-[width] duration-500" style={{ width: `${((i + 1) / n) * 100}%` }} />
        </div>

        <button type="button" aria-label="Previous slide" className="absolute inset-y-0 left-0 w-24 cursor-w-resize" onClick={() => go(i - 1)} />
        <button type="button" aria-label="Next slide" className="absolute inset-y-0 right-0 w-24 cursor-e-resize" onClick={() => go(i + 1)} />
      </div>
    </div>
  );
}

/** The common slide frame: eyebrow, title, optional lede, then content. */
export function Slide({
  eyebrow,
  title,
  lede,
  children,
  className = "",
}: {
  eyebrow?: string;
  title: ReactNode;
  lede?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex h-full flex-col px-16 pb-24 pt-16 ${className}`}>
      {eyebrow ? <p className="font-code text-[13px] uppercase tracking-[0.22em] text-faint">{eyebrow}</p> : null}
      <h2 className={`${eyebrow ? "mt-4" : ""} max-w-[30ch] text-[56px] font-medium leading-[1.04] tracking-[-0.035em]`}>{title}</h2>
      {lede ? <p className="mt-5 max-w-[68ch] text-[21px] leading-[1.5] text-dim">{lede}</p> : null}
      <div className="mt-10 min-h-0 flex-1">{children}</div>
    </div>
  );
}

/** A dark card, as the app uses for panels. */
export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-[24px] border border-edge bg-surface-2 p-7 ${className}`}>{children}</div>;
}

/** A labelled figure: mono eyebrow over a big tabular number. */
export function Stat({ label, value, note, tone }: { label: string; value: ReactNode; note?: ReactNode; tone?: "up" | "down" | "freza" }) {
  const color = tone === "up" ? "text-up" : tone === "down" ? "text-down" : tone === "freza" ? "text-freza" : "text-text";
  return (
    <div>
      <p className="font-code text-[12px] uppercase tracking-[0.2em] text-faint">{label}</p>
      <p className={`mt-2 text-[44px] font-medium tabular-nums leading-none tracking-[-0.03em] ${color}`}>{value}</p>
      {note ? <p className="mt-2 text-[15px] text-dim">{note}</p> : null}
    </div>
  );
}

/** Monospace formula block. */
export function Formula({ children }: { children: ReactNode }) {
  return (
    <pre className="whitespace-pre-wrap rounded-2xl border border-edge bg-black px-6 py-5 font-code text-[17px] leading-[1.7] text-text">
      {children}
    </pre>
  );
}

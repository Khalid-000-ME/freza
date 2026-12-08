"use client";

import dynamic from "next/dynamic";

/* Both are canvas/WebGL, so they only render in the browser. */
const GradientASCII = dynamic(() => import("./GradientASCII/GradientASCII"), { ssr: false });
const Globe = dynamic(() => import("./Globe").then((m) => m.Globe), { ssr: false });

/** The animated gradient behind the hero, without its characters or glow. */
export function HeroBackground() {
  return (
    <div className="absolute inset-0 bg-black">
      <GradientASCII glyphOpacity={0} glow={0} />
      {/* Darken the top edge so the navbar reads over the gradient. */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-black/70 to-transparent" />
      {/* A soft shade behind the words so they stay readable. */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_60%_50%_at_50%_38%,rgba(0,0,0,0.82),rgba(0,0,0,0.35)_60%,rgba(0,0,0,0)_85%)]" />
    </div>
  );
}

/** The turning globe that rises out of the hero's lower curve. */
export function HeroGlobe() {
  return <Globe className="drop-shadow-[0_-24px_80px_rgba(255,255,255,0.3)]" />;
}

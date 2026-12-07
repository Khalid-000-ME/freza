"use client";

import { useRef, type ReactNode } from "react";
import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";

/**
 * The hero as a framed card. As you scroll away, the picture drifts slower
 * than the page and zooms in slightly, the words lift and fade, and the frame
 * tightens and rounds — the page slides over it.
 */
export function ScrollHero({ background, children }: { background: ReactNode; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });

  const bgY = useTransform(scrollYProgress, [0, 1], ["0%", "28%"]);
  const bgScale = useTransform(scrollYProgress, [0, 1], [1.04, 1.18]);
  const textY = useTransform(scrollYProgress, [0, 1], [0, -140]);
  const textOpacity = useTransform(scrollYProgress, [0, 0.55], [1, 0]);
  const inset = useTransform(scrollYProgress, [0, 1], [0, 28]);
  const radius = useTransform(scrollYProgress, [0, 0.3, 1], [0, 28, 44]);

  return (
    <section ref={ref} className="relative bg-ink">
      <motion.div
        className="theme-light relative flex min-h-[92svh] items-center overflow-hidden pt-28"
        style={reduce ? undefined : { marginInline: inset, borderBottomLeftRadius: radius, borderBottomRightRadius: radius }}
      >
        <motion.div className="pointer-events-none absolute inset-0" aria-hidden="true" style={reduce ? undefined : { y: bgY, scale: bgScale }}>
          {background}
        </motion.div>
        <motion.div className="relative z-10 w-full" style={reduce ? undefined : { y: textY, opacity: textOpacity }}>
          {children}
        </motion.div>
      </motion.div>
    </section>
  );
}

/** Grows from slightly small to full size as it scrolls up into view. */
export function ScaleIn({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "center center"] });
  const scale = useTransform(scrollYProgress, [0, 1], [0.86, 1]);
  const opacity = useTransform(scrollYProgress, [0, 0.5], [0.3, 1]);
  return (
    <motion.div ref={ref} className={className} style={reduce ? undefined : { scale, opacity }}>
      {children}
    </motion.div>
  );
}

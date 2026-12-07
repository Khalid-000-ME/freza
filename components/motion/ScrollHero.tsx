"use client";

import { useRef, type ReactNode } from "react";
import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";

/**
 * The hero as a framed card. As you scroll away, the picture drifts slower
 * than the page and zooms in slightly, the words lift and fade, and the frame
 * tightens and rounds — the page slides over it.
 */
export function ScrollHero({
  background,
  children,
  below,
}: {
  background: ReactNode;
  children: ReactNode;
  /** Sits on the hero's bottom edge, half inside (the globe). */
  below?: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });

  const textY = useTransform(scrollYProgress, [0, 1], [0, -160]);
  const textOpacity = useTransform(scrollYProgress, [0, 0.5], [1, 0]);
  const inset = useTransform(scrollYProgress, [0, 1], [0, 40]);
  const radius = useTransform(scrollYProgress, [0, 1], [40, 72]);
  const belowY = useTransform(scrollYProgress, [0, 1], ["70%", "45%"]);

  return (
    <section ref={ref} className="relative bg-ink px-3 py-3 sm:p-6">
      <motion.div
        className="relative flex min-h-[calc(100svh-1.5rem)] sm:min-h-[calc(100svh-3rem)] items-center overflow-hidden rounded-[28px] sm:rounded-[40px]"
        style={reduce ? undefined : { marginInline: inset, borderRadius: radius }}
      >
        <div className="absolute inset-0">{background}</div>
        <motion.div className="pointer-events-none relative z-10 w-full px-6 pb-[min(30vh,280px)] pt-[min(16vh,150px)] sm:px-16 [&_a]:pointer-events-auto" style={reduce ? undefined : { y: textY, opacity: textOpacity }}>
          {children}
        </motion.div>
        {below ? (
          <motion.div
            className="pointer-events-none absolute inset-x-0 bottom-0 z-[5] mx-auto w-[min(1340px,174vw)]"
            style={{ y: reduce ? "70%" : belowY }}
          >
            {below}
          </motion.div>
        ) : null}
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

/**
 * Peeks over the bottom of the hero at a small scale, then grows to full size
 * as you scroll down to it.
 */
export function HeroDock({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "start 0.25"] });
  const scale = useTransform(scrollYProgress, [0, 1], [0.6, 1]);
  return (
    <motion.div
      ref={ref}
      className="relative z-20 -mt-[calc(5rem+5rem)] origin-top"
      style={reduce ? undefined : { scale }}
    >
      {children}
    </motion.div>
  );
}

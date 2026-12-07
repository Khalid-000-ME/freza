"use client";

import { motion, useReducedMotion, type HTMLMotionProps } from "motion/react";

const EASE = [0.22, 1, 0.36, 1] as const;

/** Rises, sharpens and fades in the first time it scrolls into view. */
export function Reveal({ delay = 0, y = 36, children, ...rest }: HTMLMotionProps<"div"> & { delay?: number; y?: number }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y, filter: "blur(8px)" }}
      whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      viewport={{ once: true, margin: "0px 0px -12% 0px" }}
      transition={{ duration: 0.9, ease: EASE, delay }}
      {...rest}
    >
      {children}
    </motion.div>
  );
}

/** Children reveal one after another. Wrap each child in <StaggerItem>. */
export function Stagger({ children, gap = 0.09, ...rest }: HTMLMotionProps<"div"> & { gap?: number }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      initial={reduce ? false : "hidden"}
      whileInView="shown"
      viewport={{ once: true, margin: "0px 0px -12% 0px" }}
      variants={{ hidden: {}, shown: { transition: { staggerChildren: gap } } }}
      {...rest}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({ children, ...rest }: HTMLMotionProps<"div">) {
  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 28, filter: "blur(6px)" },
        shown: { opacity: 1, y: 0, filter: "blur(0px)", transition: { duration: 0.8, ease: EASE } },
      }}
      {...rest}
    >
      {children}
    </motion.div>
  );
}

/** A bar that grows up from the baseline when it comes into view. */
export function GrowBar({ height, delay = 0, className }: { height: number; delay?: number; className?: string }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={reduce ? false : { height: 0 }}
      whileInView={{ height }}
      viewport={{ once: true }}
      transition={{ duration: 1, ease: EASE, delay }}
      style={reduce ? { height } : undefined}
    />
  );
}

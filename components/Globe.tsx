"use client";

import { useEffect, useRef } from "react";
import { geoDistance, geoGraticule10, geoInterpolate, geoOrthographic, geoPath } from "d3-geo";
import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import world from "world-atlas/countries-110m.json";

/* The three saved routes, drawn as arcs that turn with the globe. */
const ROUTES: Array<[[number, number], [number, number]]> = [
  [[77.1, 28.56], [55.36, 25.25]], // Delhi → Dubai
  [[-73.78, 40.64], [-118.41, 33.94]], // New York → Los Angeles
  [[80.17, 12.99], [103.99, 1.36]], // Chennai → Singapore
];

const land = feature(world as unknown as Topology, (world as unknown as Topology).objects.countries as GeometryCollection);
const graticule = geoGraticule10();

/**
 * A slowly turning 3D globe on canvas: land, graticule and the routes Freza
 * holds fares on. Stops turning for anyone who asks for reduced motion, and
 * while it is off screen.
 */
export function Globe({ className = "" }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const projection = geoOrthographic().clipAngle(90).precision(0.4);
    const path = geoPath(projection, ctx);
    let raf = 0;
    let visible = true;
    let size = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      size = canvas.clientWidth;
      canvas.width = size * dpr;
      canvas.height = size * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      projection.translate([size / 2, size / 2]).scale(size / 2 - 1);
    };

    const draw = (t: number) => {
      const lon = (t / 120) % 360;
      projection.rotate([-lon - 20, -18, 0]);
      ctx.clearRect(0, 0, size, size);

      /* Sphere with a soft light from the top left. */
      const g = ctx.createRadialGradient(size * 0.35, size * 0.28, size * 0.05, size / 2, size / 2, size / 2);
      g.addColorStop(0, "#14283a");
      g.addColorStop(1, "#03070c");
      ctx.beginPath();
      path({ type: "Sphere" });
      ctx.fillStyle = g;
      ctx.fill();

      ctx.beginPath();
      path(graticule);
      ctx.strokeStyle = "rgba(125,211,252,0.10)";
      ctx.lineWidth = 0.6;
      ctx.stroke();

      ctx.beginPath();
      path(land);
      ctx.fillStyle = "rgba(255,255,255,0.92)";
      ctx.fill();
      ctx.strokeStyle = "rgba(3,7,12,0.6)";
      ctx.lineWidth = 0.5;
      ctx.stroke();

      /* Routes: an arc lifted off the surface, with a dot travelling along it. */
      for (const [a, b] of ROUTES) {
        const interp = geoInterpolate(a, b);
        ctx.beginPath();
        path({ type: "LineString", coordinates: Array.from({ length: 33 }, (_, i) => interp(i / 32)) });
        ctx.strokeStyle = "#38bdf8";
        ctx.lineWidth = 1.6;
        ctx.stroke();
        const at = interp(((t / 2600) % 1 + 1) % 1);
        const [rl, rp] = projection.rotate();
        const head = projection(at);
        /* Only draw the travelling dot on the side facing us. */
        if (head && geoDistance(at, [-rl, -rp]) < Math.PI / 2) {
          ctx.beginPath();
          ctx.arc(head[0], head[1], 3, 0, Math.PI * 2);
          ctx.fillStyle = "#38bdf8";
          ctx.fill();
        }
      }

      ctx.beginPath();
      path({ type: "Sphere" });
      ctx.strokeStyle = "rgba(125,211,252,0.45)";
      ctx.lineWidth = 1;
      ctx.stroke();
    };

    const loop = (t: number) => {
      if (visible) draw(t);
      if (!reduce) raf = requestAnimationFrame(loop);
    };

    resize();
    draw(0);
    if (!reduce) raf = requestAnimationFrame(loop);
    const ro = new ResizeObserver(() => {
      resize();
      draw(performance.now());
    });
    ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    io.observe(canvas);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
    };
  }, []);

  return <canvas ref={ref} className={`aspect-square w-full ${className}`} aria-hidden="true" />;
}

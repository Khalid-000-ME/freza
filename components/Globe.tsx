"use client";

import { useEffect, useRef } from "react";
import { geoDistance, geoGraticule10, geoInterpolate, geoOrthographic, geoPath } from "d3-geo";
import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import world from "world-atlas/land-110m.json";

/* The three saved routes, drawn as arcs that turn with the globe. */
const ROUTES: Array<[[number, number], [number, number]]> = [
  [[77.1, 28.56], [55.36, 25.25]], // Delhi → Dubai
  [[-73.78, 40.64], [-118.41, 33.94]], // New York → Los Angeles
  [[80.17, 12.99], [103.99, 1.36]], // Chennai → Singapore
];

/* Major airports, joined into a dense web of flight paths behind the three live routes. */
const HUBS: Array<[number, number]> = [
  [-0.45, 51.47], [2.55, 49.01], [8.56, 50.04], [4.76, 52.31], [28.81, 40.98], [55.36, 25.25],
  [51.61, 25.27], [77.1, 28.56], [72.87, 19.09], [80.17, 12.99], [103.99, 1.36], [100.75, 13.69],
  [113.91, 22.31], [121.81, 31.14], [116.6, 40.08], [139.78, 35.55], [126.45, 37.46], [151.18, -33.95],
  [144.84, -37.67], [174.79, -37.01], [-73.78, 40.64], [-118.41, 33.94], [-87.9, 41.98], [-84.43, 33.64],
  [-79.63, 43.68], [-122.38, 37.62], [-99.07, 19.44], [-46.47, -23.43], [-58.54, -34.82], [28.24, -26.13],
  [31.4, 30.12], [36.93, -1.32], [3.32, 6.58], [37.41, 55.97], [-3.57, 40.47], [12.25, 41.8],
];
const WEB: Array<[[number, number], [number, number]]> = [];
HUBS.forEach((a, i) => {
  for (const step of [1, 4, 9, 15]) {
    const b = HUBS[(i + step) % HUBS.length];
    if (geoDistance(a, b) < 2.6) WEB.push([a, b]);
  }
});

/* Coastlines only, no national borders: no disputed boundary is drawn. */
const land = feature(world as unknown as Topology, (world as unknown as Topology).objects.land as GeometryCollection);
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
    /* The same view without clipping, to place points lifted above the far side. */
    const unclipped = geoOrthographic();
    const flat = (p: [number, number]) => unclipped.rotate(projection.rotate()).translate(projection.translate()).scale(projection.scale())(p);
    let raf = 0;
    let visible = true;
    let size = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      size = canvas.clientWidth;
      canvas.width = size * dpr;
      canvas.height = size * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      projection.translate([size / 2, size / 2]).scale(size / 2 / 1.34); // room for arcs above the rim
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

      /* Flights: arcs that lift off the surface and land elsewhere, a few at a time. */
      const [rl, rp] = projection.rotate();
      const centre: [number, number] = [-rl, -rp];
      const c = size / 2;
      /* A point at altitude h (in globe radii) above p, or null when the globe hides it. */
      const lifted = (p: [number, number], h: number): [number, number] | null => {
        const d = geoDistance(p, centre);
        if (Math.cos(d) < 0 && (1 + h) * Math.sin(d) < 1) return null;
        const base = flat(p);
        if (!base) return null;
        return [c + (base[0] - c) * (1 + h), c + (base[1] - c) * (1 + h)];
      };
      const flight = (a: [number, number], b: [number, number], head: number, tail: number, colour: string, width: number) => {
        const interp = geoInterpolate(a, b);
        const peak = Math.min(0.22, geoDistance(a, b) * 0.18);
        const steps = 48;
        let prev: [number, number] | null = null;
        for (let i = 0; i <= steps; i++) {
          const s = tail + ((head - tail) * i) / steps;
          const pt = lifted(interp(s), peak * Math.sin(Math.PI * s));
          if (pt && prev) {
            ctx.beginPath();
            ctx.moveTo(prev[0], prev[1]);
            ctx.lineTo(pt[0], pt[1]);
            ctx.globalAlpha = i / steps; // fades towards the tail
            ctx.strokeStyle = colour;
            ctx.lineWidth = width;
            ctx.stroke();
          }
          prev = pt;
        }
        ctx.globalAlpha = 1;
        const tip = lifted(interp(head), peak * Math.sin(Math.PI * head));
        if (tip) {
          ctx.beginPath();
          ctx.arc(tip[0], tip[1], width + 1, 0, Math.PI * 2);
          ctx.fillStyle = colour;
          ctx.fill();
        }
      };

      const secs = t / 1000;
      const GAP = 0.28; // seconds between take-offs
      const LIFE = 2.6; // seconds a flight is on screen
      WEB.forEach(([a, b], k) => {
        const u = (((secs - k * GAP) % (WEB.length * GAP)) + WEB.length * GAP) % (WEB.length * GAP);
        if (u > LIFE) return;
        const p = u / LIFE;
        const head = Math.min(1, p / 0.6);
        const tail = Math.max(0, (p - 0.4) / 0.6);
        flight(a, b, head, tail, "#7dd3fc", 1.2);
      });
      ROUTES.forEach(([a, b], k) => {
        const p = ((secs / 3.2 + k / 3) % 1 + 1) % 1;
        flight(a, b, Math.min(1, p / 0.6), Math.max(0, (p - 0.4) / 0.6), "#38bdf8", 2);
      });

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

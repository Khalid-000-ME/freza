"use client";

import { geoInterpolate, geoMercator, geoPath } from "d3-geo";
import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import world from "world-atlas/land-50m.json";
import type { Airport } from "@/lib/flights/airports";

/* Coastlines only, no national borders: no disputed boundary is drawn. */
const topo = world as unknown as Topology<{ land: GeometryCollection }>;
const land = feature(topo, topo.objects.land);

const W = 320;
const H = 250;

/** The real route on a real map (Natural Earth via world-atlas). */
export function RouteMap({ from, to }: { from: Airport; to: Airport }) {
  const a: [number, number] = [from.lon, from.lat];
  const b: [number, number] = [to.lon, to.lat];
  const mid = geoInterpolate(a, b)(0.5);

  /* Rotating to the midpoint keeps routes across the date line in one piece. */
  const projection = geoMercator()
    .rotate([-mid[0], 0])
    .fitExtent([[50, 50], [W - 50, H - 50]], { type: "LineString", coordinates: [a, b] });
  if (projection.scale() > 900) {
    projection.scale(900).center([0, mid[1]]).translate([W / 2, H / 2]);
  }
  projection.clipExtent([[0, 0], [W, H]]);

  const path = geoPath(projection);
  const pa = projection(a)!;
  const pb = projection(b)!;
  const pm = projection(mid)!;
  const angle = (Math.atan2(pb[1] - pa[1], pb[0] - pa[0]) * 180) / Math.PI;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" role="img" aria-label={`Route from ${from.city} to ${to.city}`}>
      <path d={path(land) ?? ""} fill="#e5e5e5" stroke="#0a0a0a" strokeWidth="0.6" />
      <path
        d={path({ type: "LineString", coordinates: [a, b] }) ?? ""}
        fill="none"
        stroke="#38bdf8"
        strokeWidth="1.8"
        strokeDasharray="2 4"
        strokeLinecap="round"
      />
      {[pa, pb].map((p, i) => (
        <circle key={i} cx={p[0]} cy={p[1]} r="4" fill="#38bdf8" stroke="#0a0a0a" strokeWidth="1.5" />
      ))}
      <g transform={`translate(${pm[0]},${pm[1]}) rotate(${angle})`}>
        <path d="M11 0 2 -2 -3 -11 -6 -11 -4 -2 -9 -1.500 -11 -4.500 -13 -4.500 -11.500 0 -13 4.500 -11 4.500 -9 1.500 -4 2 -6 11 -3 11 2 2Z" fill="#38bdf8" />
      </g>
    </svg>
  );
}

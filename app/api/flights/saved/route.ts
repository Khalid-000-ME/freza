import { promises as fs } from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { airport } from "@/lib/flights/airports";

export const dynamic = "force-dynamic";

/** The saved routes, for the quick-pick chips. */
export async function GET() {
  const dir = path.join(process.cwd(), "data", "fare-snapshots");
  const files = (await fs.readdir(dir).catch(() => [] as string[])).filter((f) => f.endsWith(".json"));
  const routes = files.map((f) => {
    const [from, to, y, m, d, cabin] = f.replace(".json", "").split("-");
    return {
      from: { iata: from, city: airport(from)?.city ?? from },
      to: { iata: to, city: airport(to)?.city ?? to },
      date: `${y}-${m}-${d}`,
      cabin,
    };
  });
  return NextResponse.json({ mode: process.env.FARE_SEARCH_MODE === "live" ? "live" : "saved", routes });
}

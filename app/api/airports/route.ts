import { NextResponse } from "next/server";
import { findAirports } from "@/lib/flights/airports";

export const dynamic = "force-dynamic";

/** Autocomplete from the bundled list; no outside call. */
export async function GET(req: Request) {
  return NextResponse.json(findAirports(new URL(req.url).searchParams.get("q") ?? ""));
}

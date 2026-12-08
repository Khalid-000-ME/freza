import { NextResponse } from "next/server";
import { assertDevnet } from "@/config";
import { rebalance } from "@/lib/rebalance";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Keeper only: run with REBALANCE_SECRET as a bearer token. ?dry=1 reports without trading. */
export async function POST(req: Request) {
  assertDevnet();
  const secret = process.env.REBALANCE_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "not allowed" }, { status: 401 });
  }
  const dryRun = new URL(req.url).searchParams.get("dry") === "1";
  try {
    return NextResponse.json({ dryRun, steps: await rebalance({ dryRun }) });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}

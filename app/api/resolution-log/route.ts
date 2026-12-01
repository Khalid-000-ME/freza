import { promises as fs } from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/** The public audit trail: every rung resolution, its observation and evidence hash. */
export async function GET() {
  try {
    const text = await fs.readFile(
      path.join(process.cwd(), "data", "resolution-log.json"),
      "utf8",
    );
    return new NextResponse(text, { headers: { "content-type": "application/json" } });
  } catch {
    return NextResponse.json({ entries: [], note: "nothing resolved yet" });
  }
}

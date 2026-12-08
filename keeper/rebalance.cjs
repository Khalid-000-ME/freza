/**
 * Bring each step's price back to what Freza sells at, using the app's
 * /api/rebalance. Run it on a schedule (e.g. hourly) while holds are on sale.
 *
 *   npm run rebalance            trade
 *   npm run rebalance -- --dry   report only
 *
 * Needs REBALANCE_SECRET (from .env.local) and APP_URL (default localhost:3000).
 */
const fs = require("node:fs");
const path = require("node:path");

function secret() {
  if (process.env.REBALANCE_SECRET) return process.env.REBALANCE_SECRET;
  const env = path.join(__dirname, "..", ".env.local");
  if (!fs.existsSync(env)) return "";
  const line = fs.readFileSync(env, "utf8").split("\n").find((l) => l.startsWith("REBALANCE_SECRET="));
  return line ? line.slice("REBALANCE_SECRET=".length).trim() : "";
}

(async () => {
  const dry = process.argv.includes("--dry");
  const base = process.env.APP_URL || "http://localhost:3000";
  const res = await fetch(`${base}/api/rebalance${dry ? "?dry=1" : ""}`, {
    method: "POST",
    headers: { authorization: `Bearer ${secret()}` },
  });
  const body = await res.json();
  if (!res.ok) {
    console.error(`[rebalance] ${res.status} ${body.error}`);
    process.exit(1);
  }
  for (const s of body.steps) {
    console.log(
      `[rebalance] ${s.product} step ${s.step}: ${s.before.toFixed(3)} -> ${s.after.toFixed(3)} ` +
        `(target ${s.target.toFixed(3)}), ${s.trades.length} trade(s)`,
    );
  }
})().catch((e) => {
  console.error(`[rebalance] ${e.message}`);
  process.exit(1);
});

export function usd(n: number, dp = 2): string {
  return `$${n.toLocaleString("en-US", { minimumFractionDigits: dp, maximumFractionDigits: dp })}`;
}

export function pct(n: number, dp = 2): string {
  return `${(n * 100).toFixed(dp)}%`;
}

export function signedPct(n: number, dp = 1): string {
  return `${n > 0 ? "+" : ""}${(n * 100).toFixed(dp)}%`;
}

export function price(n: number, currency = ""): string {
  const dp = n >= 1000 ? 0 : n >= 10 ? 2 : 4;
  const s = n.toLocaleString("en-US", { minimumFractionDigits: dp, maximumFractionDigits: dp });
  return currency ? `${s} ${currency}` : s;
}

export function countdown(expiryTs: number, nowSecs = Math.floor(Date.now() / 1000)): string {
  const total = expiryTs - nowSecs;
  if (total <= 0) return "expired";
  const d = Math.floor(total / 86400);
  const h = Math.floor((total % 86400) / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m ${s}s`;
}

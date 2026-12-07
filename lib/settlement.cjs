/**
 * What the keeper should do about one product right now.
 *
 * Pure: no chain, no files, no clock. keeper/settle-auto.cjs follows it every
 * pass, so the rules that decide whether money settles, waits or is refunded
 * live in one place the tests can pin down.
 *
 *   wait    nothing to do yet
 *   attest  record the fare now (we are inside the settlement window)
 *   settle  a valid reading exists: resolve every rung from it
 *   refund  no valid reading will ever exist: pay holders their fee back
 *   done    already resolved or refunded
 *
 * Once a refund has started it never turns back into a settlement, even if a
 * reading turns up later: half the holders would be paid one way and half the
 * other.
 */

/** Seconds either side of 12:00 UTC a reading counts. Mirrors CONFIG.maxAttestedLagSecs. */
const SETTLEMENT_WINDOW_SECS = 3600;
/** How long after expiry a manual, in-window reading may still be filed before refunds start. */
const REFUND_AFTER_SECS = 24 * 3600;

function validReading(product, readings, windowSecs = SETTLEMENT_WINDOW_SECS) {
  let best = null;
  for (const r of readings || []) {
    const lag = Math.abs(r.publishTime - product.expiryTs);
    if (lag > windowSecs) continue;
    if (!best || lag < Math.abs(best.publishTime - product.expiryTs)) best = r;
  }
  return best;
}

/**
 * Where a reading came from. Taken from the hashed (and so signed) raw
 * evidence, never from an unsigned label, so one source cannot pass itself off
 * as two.
 */
function sourceOf(reading) {
  try {
    const raw = typeof reading.raw === "string" ? JSON.parse(reading.raw) : reading.raw;
    if (raw && raw.mode === "manual-operator-attestation") return `manual:${(raw.site || "unspecified").toLowerCase()}`;
    if (raw && raw.search_metadata) return "google-flights";
  } catch {
    /* fall through */
  }
  return reading.source || "unknown";
}

/**
 * The settlement fare: one reading per source (the one closest to 12:00 UTC),
 * then the median across sources. With one source this is that reading; with
 * three, one bad source cannot move the result.
 */
function settlementReading(product, readings, windowSecs = SETTLEMENT_WINDOW_SECS) {
  const bySource = new Map();
  for (const r of readings || []) {
    if (Math.abs(r.publishTime - product.expiryTs) > windowSecs) continue;
    const src = sourceOf(r);
    const cur = bySource.get(src);
    if (!cur || Math.abs(r.publishTime - product.expiryTs) < Math.abs(cur.publishTime - product.expiryTs)) bySource.set(src, r);
  }
  if (bySource.size === 0) return null;
  const picked = [...bySource.entries()].map(([source, r]) => ({ source, r })).sort((a, b) => a.r.price - b.r.price);
  const mid = Math.floor(picked.length / 2);
  const price = picked.length % 2 ? picked[mid].r.price : (picked[mid - 1].r.price + picked[mid].r.price) / 2;
  const anchor = picked.reduce((a, b) =>
    Math.abs(b.r.price - price) < Math.abs(a.r.price - price) ? b : a,
  ).r;
  const lo = picked[0].r.price;
  const hi = picked[picked.length - 1].r.price;
  return {
    ...anchor,
    price,
    sources: picked.map(({ source, r }) => ({ source, price: r.price, publishTime: r.publishTime, evidence: r.evidence })),
    /** How far the sources disagree, as a fraction of the median. */
    spread: price > 0 ? (hi - lo) / price : 0,
  };
}

function settlementAction(product, readings, nowSecs, opts = {}) {
  const windowSecs = opts.windowSecs ?? SETTLEMENT_WINDOW_SECS;
  const refundAfter = opts.refundAfterSecs ?? REFUND_AFTER_SECS;
  const T = product.expiryTs;

  if (product.status === "resolved" || product.status === "refunded") return { action: "done" };
  if (product.status === "refunding") return { action: "refund", reason: "refund already under way" };
  if (nowSecs < T - windowSecs) return { action: "wait", reason: "settlement window not open" };

  const reading = settlementReading(product, readings, windowSecs);
  if (nowSecs < T) {
    return reading
      ? { action: "wait", reason: "reading recorded, waiting for expiry" }
      : { action: "attest", reason: "inside the window before expiry, no reading yet" };
  }
  if (reading) return { action: "settle", reading };
  if (nowSecs <= T + windowSecs) return { action: "attest", reason: "inside the window after expiry, no reading yet" };
  if (nowSecs >= T + refundAfter) return { action: "refund", reason: "no valid reading was recorded in the window" };
  return {
    action: "wait",
    reason: `window missed; an operator can still file an in-window reading until ${new Date((T + refundAfter) * 1000).toISOString()}, then holders are refunded`,
  };
}

/**
 * A holder's fee for one rung, from their own mUSDC movements in the
 * transactions that touched that rung: what they paid in, less what they took
 * back by unlocking early. Never negative.
 */
function netPaid(deltas) {
  const net = deltas.reduce((s, d) => s - d, 0);
  return Math.max(0, Math.round(net * 1e6) / 1e6);
}

module.exports = {
  SETTLEMENT_WINDOW_SECS,
  REFUND_AFTER_SECS,
  validReading,
  sourceOf,
  settlementReading,
  settlementAction,
  netPaid,
};

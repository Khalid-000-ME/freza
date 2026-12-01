/**
 * Market naming. Pure: no SDK, no chain — so it is unit-testable on its own.
 *
 * The on-chain bound is 1..64 BYTES, not characters. Our labels contain
 * non-ASCII (→, ₹, ₦), so truncating on characters would overflow.
 */
export function utf8Length(s: string): number {
  return new TextEncoder().encode(s).length;
}

export function truncateName(name: string, maxBytes = 64): string {
  const bytes = new TextEncoder().encode(name);
  if (bytes.length <= maxBytes) return name;
  const decoded = new TextDecoder().decode(bytes.slice(0, maxBytes));
  // Drop a trailing partial code point (decoded as U+FFFD).
  return decoded.replace(/�+$/, "");
}

export function marketName(assetId: string, tenorDays: number, strike: number): string {
  return truncateName(`${assetId} ${tenorDays}d K=${strike.toFixed(4)}`);
}

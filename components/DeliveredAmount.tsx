/**
 * FX copy rule: NEVER say "the rate goes up" or "down". Say what arrives.
 * Users get rate direction backwards nearly every time, and a lock they
 * misunderstand is worse than no lock.
 */
const SYMBOLS: Record<string, string> = { INR: "₹", TRY: "₺", NGN: "₦", PHP: "₱", USD: "$" };

export function formatDelivered(amount: number, currency: string): string {
  const symbol = SYMBOLS[currency] ?? "";
  const n = amount >= 1000 ? Math.round(amount) : Math.round(amount * 100) / 100;
  return `${symbol}${n.toLocaleString("en-US")}${symbol ? "" : ` ${currency}`}`;
}

export function DeliveredAmount({
  usdSent,
  rate,
  currency,
}: {
  usdSent: number;
  rate: number;
  currency: string;
}) {
  return (
    <div className="rounded-xl bg-edge/40 p-4">
      <p className="label">You send</p>
      <p className="text-xl font-semibold">${usdSent.toLocaleString("en-US")}</p>
      <p className="label mt-3">Guaranteed to arrive</p>
      <p className="text-3xl font-bold text-freza">{formatDelivered(usdSent * rate, currency)}</p>
      <p className="mt-2 text-xs text-slate-400">
        If fewer than this arrives on the settlement date, the lock pays you the shortfall in
        mUSDC, in steps, up to the cap below.
      </p>
    </div>
  );
}

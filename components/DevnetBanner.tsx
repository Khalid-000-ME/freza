/** Play-money strip. Never subtle, never dismissible. */
export function DevnetBanner() {
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-warn/20 bg-warn/10 px-4 py-1.5 text-center text-[0.6875rem] tracking-wide text-warn backdrop-blur">
      Solana devnet. Play money, no real value.
    </div>
  );
}

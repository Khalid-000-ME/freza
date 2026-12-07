"use client";

import { useBurnerWallet } from "@/lib/useBurnerWallet";

/**
 * Judges will not install a wallet and switch it to devnet. A burner is created
 * in the browser on first load and funded by the pm-AMM faucet.
 */
export function BurnerBadge({ burner }: { burner: ReturnType<typeof useBurnerWallet> }) {
  const { publicKey, balances, status, error, reset } = burner;

  return (
    <div className="card flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
      <div>
        <p className="label">Your devnet wallet</p>
        <p className="font-code text-text">
          {publicKey ? `${publicKey.toBase58().slice(0, 6)}…${publicKey.toBase58().slice(-4)}` : "…"}
        </p>
      </div>
      <div>
        <p className="label">mUSDC</p>
        <p className="font-semibold">{balances ? balances.usdc.toFixed(2) : "—"}</p>
      </div>
      <div>
        <p className="label">SOL</p>
        <p className="font-semibold">{balances ? balances.sol.toFixed(4) : "—"}</p>
      </div>
      <div className="ml-auto flex items-center gap-3">
        <span
          className={
            status === "ready"
              ? "text-up"
              : status === "error"
                ? "text-down"
                : "text-dim"
          }
        >
          {status === "funding" ? "funding from faucet…" : status}
        </span>
        <button className="underline text-dim hover:text-text" onClick={reset} type="button">
          new wallet
        </button>
      </div>
      {error ? (
        <p className="w-full text-warn">
          Faucet: {error}. It allows one claim per wallet per hour — try &ldquo;new wallet&rdquo; or
          wait.
        </p>
      ) : null}
      <p className="w-full text-faint">
        Created in your browser, funded with play money. The key lives in localStorage; never use
        this pattern with real funds.
      </p>
    </div>
  );
}

"use client";

import { useState } from "react";
import { ShieldAlert, ShieldCheck } from "lucide-react";
import { useBurnerWallet } from "@/lib/useBurnerWallet";
import { WalletBackup, WalletRestore } from "./WalletBackup";

type Panel = null | "backup" | "restore";

/**
 * The devnet wallet made in this browser: balances, backup, restore. Starting a
 * new wallet is guarded, because it throws away whatever the old one holds.
 */
export function BurnerBadge({ burner }: { burner: ReturnType<typeof useBurnerWallet> }) {
  const { publicKey, balances, status, error, reset, backedUp } = burner;
  const [panel, setPanel] = useState<Panel>(null);
  const address = publicKey?.toBase58();

  function newWallet() {
    const holds = (balances?.usdc ?? 0) > 0 || (balances?.sol ?? 0) > 0;
    const warning = backedUp
      ? "Start a new wallet? This browser will forget the current one. You can restore it from your saved key."
      : "This wallet is NOT backed up. Starting a new one loses its funds and every hold in it, for good. Continue anyway?";
    if (holds && !window.confirm(warning)) return;
    reset();
  }

  return (
    <div className="card space-y-3 text-xs">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <div>
          <p className="label">Your devnet wallet</p>
          <p className="font-code text-sm text-text">{address ? `${address.slice(0, 6)}…${address.slice(-4)}` : "…"}</p>
        </div>
        <div>
          <p className="label">mUSDC</p>
          <p className="text-sm font-semibold tabular-nums">{balances ? balances.usdc.toFixed(2) : "—"}</p>
        </div>
        <div>
          <p className="label">SOL</p>
          <p className="text-sm font-semibold tabular-nums">{balances ? balances.sol.toFixed(4) : "—"}</p>
        </div>
        <span className={`chip ${backedUp ? "text-up" : "text-warn"}`}>
          {backedUp ? <ShieldCheck className="h-3.5 w-3.5" /> : <ShieldAlert className="h-3.5 w-3.5" />}
          {backedUp ? "Backed up" : "Not backed up"}
        </span>
        <span className={`ml-auto ${status === "ready" ? "text-up" : status === "error" ? "text-down" : "text-dim"}`}>
          {status === "funding" ? "funding…" : status}
        </span>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-ghost" onClick={() => setPanel(panel === "backup" ? null : "backup")}>
          Back up key
        </button>
        <button type="button" className="btn-ghost" onClick={() => setPanel(panel === "restore" ? null : "restore")}>
          Restore
        </button>
        <button type="button" className="btn-ghost text-dim" onClick={newWallet}>
          New wallet
        </button>
      </div>
      {panel === "backup" ? <WalletBackup burner={burner} compact /> : null}
      {panel === "restore" ? <WalletRestore burner={burner} onDone={() => setPanel(null)} /> : null}
      {error ? (
        <p className="text-warn">
          Couldn&apos;t fund this wallet: {error}. The faucet allows one claim per wallet per hour; wait and reload.
        </p>
      ) : null}
      <p className="text-faint">Made in your browser and funded with play money. Devnet only.</p>
    </div>
  );
}

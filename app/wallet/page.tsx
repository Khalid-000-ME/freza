"use client";

import Link from "next/link";
import { useState } from "react";
import { BurnerBadge } from "@/components/BurnerBadge";
import { PageHeader } from "@/components/PageHeader";
import { useBurnerWallet } from "@/lib/useBurnerWallet";

/** The devnet wallet: balances, backup, restore and starting over, on its own page. */
export default function WalletPage() {
  const burner = useBurnerWallet({ storageKey: "freza-burner" });
  const [funding, setFunding] = useState(false);
  const [fundMsg, setFundMsg] = useState<string | null>(null);
  return (
    <main className="shell space-y-6 pb-28 pt-28">
      <PageHeader
        eyebrow="Your wallet"
        title="Wallet"
        lead="Made in this browser and funded with devnet play money. Back up the key: Freza keeps no copy, and your holds live in this wallet."
      />
      <BurnerBadge burner={burner} />
      <div className="card-muted flex flex-wrap items-center gap-4 px-7 py-6">
        <div className="min-w-0 flex-1">
          <p className="label">Test funds</p>
          <p className="mt-2 text-sm text-dim">
            Devnet play money for trying Freza: mUSDC for holds and a little SOL for network fees. The faucet gives up to 1,000 mUSDC an hour.
          </p>
          {fundMsg ? <p className="mt-2 text-sm text-warn">{fundMsg}</p> : null}
        </div>
        <button
          type="button"
          className="btn-primary"
          disabled={funding || !burner.publicKey}
          onClick={async () => {
            setFunding(true);
            setFundMsg(null);
            const why = await burner.topUp();
            setFundMsg(why ? `Not topped up: ${why}` : "Topped up.");
            setFunding(false);
          }}
        >
          {funding ? "Asking the faucet…" : "Get test funds"}
        </button>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {[
          ["Back up", "Download the key file. It is the only way to get this wallet and its holds back."],
          ["Restore", "Paste a saved key to bring a wallet into this browser."],
          ["New wallet", "Starts over. Guarded, because it drops whatever the old wallet holds."],
        ].map(([t, b]) => (
          <div key={t} className="card-muted px-7 py-7">
            <p className="label">{t}</p>
            <p className="mt-3 text-sm text-dim">{b}</p>
          </div>
        ))}
      </div>
      <p className="text-center">
        <Link href="/positions" className="mono-link">
          see my holds ↗
        </Link>
      </p>
    </main>
  );
}

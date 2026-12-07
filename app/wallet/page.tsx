"use client";

import Link from "next/link";
import { BurnerBadge } from "@/components/BurnerBadge";
import { PageHeader } from "@/components/PageHeader";
import { useBurnerWallet } from "@/lib/useBurnerWallet";

/** The devnet wallet: balances, backup, restore and starting over, on its own page. */
export default function WalletPage() {
  const burner = useBurnerWallet({ storageKey: "freza-burner" });
  return (
    <main className="shell space-y-6 pb-28 pt-28">
      <PageHeader
        eyebrow="Your wallet"
        title="Wallet"
        lead="Made in this browser and funded with devnet play money. Back up the key: Freza keeps no copy, and your holds live in this wallet."
      />
      <BurnerBadge burner={burner} />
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

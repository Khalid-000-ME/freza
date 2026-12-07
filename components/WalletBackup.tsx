"use client";

import { useState } from "react";
import bs58 from "bs58";
import { Copy, Download, KeyRound, Upload } from "lucide-react";
import type { useBurnerWallet } from "@/lib/useBurnerWallet";

type Burner = ReturnType<typeof useBurnerWallet>;

/** Save the wallet key: copy it, or download a file Phantom and solana-keygen both read. */
export function WalletBackup({ burner, compact = false }: { burner: Burner; compact?: boolean }) {
  const [copied, setCopied] = useState(false);
  const [ticked, setTicked] = useState(false);
  const secret = burner.exportKey();
  const address = burner.publicKey?.toBase58() ?? "";

  function download() {
    if (!secret) return;
    const file = {
      app: "Freza (devnet)",
      address,
      secretKeyBase58: secret,
      secretKeyBytes: Array.from(bs58.decode(secret)),
      howToRestore:
        "Freza: My holds > Restore, paste secretKeyBase58. Phantom: Import private key, paste secretKeyBase58. " +
        "solana-keygen: save secretKeyBytes alone as a .json file.",
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(file, null, 2)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `freza-wallet-${address.slice(0, 6)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setTicked(true);
  }

  async function copy() {
    if (!secret) return;
    await navigator.clipboard.writeText(secret);
    setCopied(true);
  }

  return (
    <div className={compact ? "space-y-3" : "card space-y-3 ring-1 ring-warn/40"}>
      <div className="flex items-start gap-3">
        <span className="icon-btn shrink-0 bg-warn/15 text-warn">
          <KeyRound className="h-4 w-4" />
        </span>
        <div>
          <p className="font-medium">Save your wallet key first</p>
          <p className="mt-1 text-sm text-dim">
            Your hold lives in a wallet made in this browser. If you clear your browser data or switch device without
            this key, the hold and anything it pays are gone. Nobody, including Freza, can recover it.
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-primary" onClick={download}>
          <Download className="h-4 w-4" /> Download key file
        </button>
        <button type="button" className="btn-ghost" onClick={copy}>
          <Copy className="h-4 w-4" /> {copied ? "Copied" : "Copy key"}
        </button>
      </div>
      {!burner.backedUp ? (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={ticked} onChange={(e) => setTicked(e.target.checked)} />
          I&apos;ve saved it somewhere safe
          <button type="button" className="btn-accent ml-auto" disabled={!ticked} onClick={burner.markBackedUp}>
            Continue
          </button>
        </label>
      ) : (
        <p className="text-sm text-up">Backed up.</p>
      )}
    </div>
  );
}

/** Restore a wallet from a saved key, e.g. on a new device. */
export function WalletRestore({ burner, onDone }: { burner: Burner; onDone?: () => void }) {
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function fromFile(f: File) {
    try {
      const j = JSON.parse(await f.text());
      setValue(j.secretKeyBase58 ?? (Array.isArray(j) ? bs58.encode(Uint8Array.from(j)) : ""));
    } catch {
      setError("That file is not a Freza key file.");
    }
  }

  function restore() {
    try {
      burner.importKey(value);
      setError(null);
      onDone?.();
    } catch {
      setError("That is not a valid wallet key.");
    }
  }

  return (
    <div className="space-y-2">
      <input
        className="w-full rounded-xl bg-surface-2 px-3 py-2 font-code text-xs"
        placeholder="Paste your saved key"
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
      <div className="flex flex-wrap items-center gap-2">
        <label className="btn-ghost cursor-pointer">
          <Upload className="h-4 w-4" /> Key file
          <input type="file" accept=".json" className="hidden" onChange={(e) => e.target.files?.[0] && fromFile(e.target.files[0])} />
        </label>
        <button type="button" className="btn-primary" disabled={!value.trim()} onClick={restore}>
          Restore wallet
        </button>
      </div>
      {error ? <p className="text-sm text-down">{error}</p> : null}
      <p className="text-xs text-faint">This replaces the wallet in this browser. Back that one up first if it holds anything.</p>
    </div>
  );
}

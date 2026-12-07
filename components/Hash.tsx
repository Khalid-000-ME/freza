"use client";

import { useState } from "react";
import { Check, Copy, ExternalLink } from "lucide-react";
import { accountUrl, truncate, txUrl } from "@/lib/explorer";

/**
 * A hash or address: truncated, mono, copyable, and linked to the right
 * explorer for the right cluster. A judge who cannot verify a claim assumes
 * it is false.
 */
export function Hash({
  value,
  kind = "account",
  label,
}: {
  value: string;
  kind?: "account" | "tx";
  label?: string;
}) {
  const [copied, setCopied] = useState(false);
  const href = kind === "tx" ? txUrl(value) : accountUrl(value);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    } catch {
      /* clipboard blocked — the explorer link still works */
    }
  }

  return (
    <span className="inline-flex items-center gap-1.5">
      {label ? <span className="text-faint">{label}</span> : null}
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-1 font-code text-xs text-dim transition-colors hover:text-freza"
      >
        {truncate(value, kind === "tx" ? 6 : 4, 4)}
        <ExternalLink className="h-3 w-3" />
      </a>
      <button
        type="button"
        onClick={copy}
        aria-label={copied ? "Copied" : "Copy"}
        className="text-faint transition-colors hover:text-text"
      >
        {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
      </button>
    </span>
  );
}

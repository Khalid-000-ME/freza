"use client";

import { Check, Circle, Loader2, X } from "lucide-react";
import { Hash } from "./Hash";

export type TxStep = {
  label: string;
  status: "pending" | "sending" | "done" | "failed";
  signature?: string;
  error?: string;
};

/** Multi-transaction progress, for a buy that had to be split. */
export function TxProgress({ steps }: { steps: TxStep[] }) {
  if (steps.length === 0) return null;
  return (
    <ol className="space-y-2 text-sm">
      {steps.map((s, i) => (
        <li key={i} className="flex items-start gap-2">
          <span className="mt-1">
            {s.status === "done" ? (
              <Check className="h-3.5 w-3.5 text-up" />
            ) : s.status === "failed" ? (
              <X className="h-3.5 w-3.5 text-down" />
            ) : s.status === "sending" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-freza" />
            ) : (
              <Circle className="h-3.5 w-3.5 text-faint" />
            )}
          </span>
          <span className="min-w-0">
            <span className="text-dim">{s.label}</span>
            {s.signature ? (
              <span className="ml-2">
                <Hash value={s.signature} kind="tx" />
              </span>
            ) : null}
            {s.error ? <span className="ml-2 text-xs text-down">{s.error}</span> : null}
          </span>
        </li>
      ))}
    </ol>
  );
}

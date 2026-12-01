type Kind = "pyth" | "attested" | "api" | "simulated";

const COPY: Record<Kind, { text: string; cls: string; detail: string }> = {
  pyth: {
    text: "Pyth oracle",
    cls: "bg-emerald-500/15 text-emerald-300",
    detail: "Settles from a public Pyth price feed. Anyone can read the same number.",
  },
  api: {
    text: "Public API",
    cls: "bg-sky-500/15 text-sky-300",
    detail:
      "Settles from CoinGecko's published rate. That is a public API, not an oracle: " +
      "we read it, and every observation we settle from is in the public log.",
  },
  attested: {
    text: "Attested — see evidence",
    cls: "bg-amber-500/15 text-amber-300",
    detail:
      "Settles from our own signed observation, with the raw evidence published. " +
      "That is a trusted operator, not a trustless oracle.",
  },
  simulated: {
    text: "SIMULATED PRICE",
    cls: "bg-red-500/20 text-red-300",
    detail: "Not a live price. Offline UI mode — do not read anything into these numbers.",
  },
};

export function SourceBadge({
  kind,
  evidenceUri,
  showDetail = false,
}: {
  kind: Kind;
  evidenceUri?: string;
  showDetail?: boolean;
}) {
  const c = COPY[kind];
  return (
    <span className="inline-flex flex-col gap-1">
      <span className={`inline-flex w-fit items-center rounded-full px-2 py-0.5 text-xs font-semibold ${c.cls}`}>
        {c.text}
        {evidenceUri ? (
          <a href={evidenceUri} target="_blank" rel="noreferrer" className="ml-1 underline">
            evidence
          </a>
        ) : null}
      </span>
      {showDetail ? <span className="text-xs text-slate-400">{c.detail}</span> : null}
    </span>
  );
}

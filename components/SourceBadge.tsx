type Kind = "attested" | "simulated";

const COPY: Record<Kind, { text: string; cls: string; detail: string }> = {
  attested: {
    text: "Attested fare — see evidence",
    cls: "bg-amber-100 text-amber-900",
    detail:
      "Settles from our own signed reading of the fare, with the raw evidence published. " +
      "That is a trusted operator, not a trustless oracle.",
  },
  simulated: {
    text: "SIMULATED FARE",
    cls: "bg-red-100 text-red-800",
    detail: "Not a real fare. Offline UI mode — do not read anything into these numbers.",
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
        {evidenceUri && kind === "attested" ? "Attested fare" : c.text}
        {evidenceUri ? (
          <a href={evidenceUri} target="_blank" rel="noreferrer" className="ml-1 underline">
            see evidence
          </a>
        ) : null}
      </span>
      {showDetail ? <span className="text-xs text-dim">{c.detail}</span> : null}
    </span>
  );
}

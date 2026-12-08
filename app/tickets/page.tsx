"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { Download, ExternalLink, Trash2 } from "lucide-react";
import { BoardingPass } from "@/components/BookFlight";
import { PageHeader } from "@/components/PageHeader";
import { usd } from "@/lib/format";
import { downloadTicketPdf } from "@/lib/ticketPdf";
import { useTickets, type DemoTicket } from "@/lib/tickets";
import { useBurnerWallet } from "@/lib/useBurnerWallet";

type Sort = "flight" | "booked";

/** One ticket with its actions: open, save as PDF, remove. */
function TicketItem({ t, onRemove }: { t: DemoTicket; onRemove: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [saving, setSaving] = useState(false);
  return (
    <div className="space-y-3">
      <div ref={ref}>
        <BoardingPass t={t} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Link href={`/tickets/${t.id}`} className="btn-ghost px-4 py-2 text-sm">
          <ExternalLink className="h-3.5 w-3.5" /> Open
        </Link>
        <button
          type="button"
          className="btn-ghost px-4 py-2 text-sm"
          disabled={saving}
          onClick={async () => {
            if (!ref.current) return;
            setSaving(true);
            try {
              await downloadTicketPdf(ref.current, t);
            } finally {
              setSaving(false);
            }
          }}
        >
          <Download className="h-3.5 w-3.5" /> {saving ? "Preparing…" : "PDF"}
        </button>
        <button
          type="button"
          className="ml-auto px-3 py-2 text-sm text-faint transition-colors hover:text-down"
          onClick={() => {
            if (window.confirm("Remove this ticket from this browser? The payment stays on chain.")) onRemove();
          }}
        >
          <Trash2 className="inline h-3.5 w-3.5" /> Remove
        </button>
      </div>
    </div>
  );
}

/** Every ticket this wallet has booked in this browser, with tools to manage them. */
export default function TicketsPage() {
  const burner = useBurnerWallet({ storageKey: "freza-burner" });
  const { tickets, remove } = useTickets(burner.publicKey?.toBase58() ?? null);
  const [sort, setSort] = useState<Sort>("flight");
  const [query, setQuery] = useState("");

  const today = new Date().toISOString().slice(0, 10);
  const shown = tickets
    .filter((t) => `${t.from} ${t.to} ${t.airline} ${t.reference}`.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => (sort === "flight" ? a.date.localeCompare(b.date) : b.bookedAt - a.bookedAt));
  const saved = tickets.reduce((s, t) => s + t.holdValueAtBooking, 0);
  const upcoming = tickets.filter((t) => t.date >= today).length;

  return (
    <main className="shell space-y-8 pb-28 pt-28">
      <PageHeader eyebrow="Booked" title="Your tickets" lead="Flights booked on a frozen fare, with what each freeze paid." />

      {tickets.length === 0 ? (
        <div className="card-muted px-6 py-14 text-center">
          <p className="text-xl">No tickets yet</p>
          <p className="mt-2 text-sm text-dim">Freeze a fare, then book it from My holds.</p>
          <Link href="/positions" className="btn-primary mt-6">
            My holds
          </Link>
        </div>
      ) : (
        <>
          <section className="grid gap-px overflow-hidden rounded-[28px] border border-edge bg-edge sm:grid-cols-3">
            {[
              ["Tickets", String(tickets.length)],
              ["Upcoming", String(upcoming)],
              ["Saved by freezing", usd(saved)],
            ].map(([k, v]) => (
              <div key={k} className="bg-surface px-6 py-6">
                <p className="label">{k}</p>
                <p className={`mt-3 text-2xl tabular-nums ${k.startsWith("Saved") ? "text-up" : ""}`}>{v}</p>
              </div>
            ))}
          </section>

          <div className="flex flex-wrap items-center gap-3">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Find by airport, airline or reference"
              className="min-w-0 flex-1 rounded-full border border-edge bg-surface px-5 py-2.5 text-sm outline-none placeholder:text-faint focus:border-edge-strong"
            />
            <div className="flex rounded-full border border-edge p-1">
              {(["flight", "booked"] as Sort[]).map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={sort === s}
                  onClick={() => setSort(s)}
                  className={`rounded-full px-4 py-1.5 text-sm ${sort === s ? "bg-text text-ink" : "text-dim"}`}
                >
                  {s === "flight" ? "By flight date" : "Recently booked"}
                </button>
              ))}
            </div>
          </div>

          {shown.length === 0 ? <p className="text-center text-sm text-dim">No ticket matches “{query}”.</p> : null}
          <div className="grid gap-8 lg:grid-cols-2">
            {shown.map((t) => (
              <TicketItem key={t.id} t={t} onRemove={() => remove(t.id)} />
            ))}
          </div>
        </>
      )}
    </main>
  );
}

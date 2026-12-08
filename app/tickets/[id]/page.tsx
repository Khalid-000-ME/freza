"use client";

import Link from "next/link";
import { use, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Download, Trash2 } from "lucide-react";
import { BoardingPass } from "@/components/BookFlight";
import { useTicket, useTickets } from "@/lib/tickets";
import { downloadTicketPdf } from "@/lib/ticketPdf";
import { usd } from "@/lib/format";

/** One booked ticket, with what the freeze did for it and a PDF to keep. */
export default function TicketPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const t = useTicket(decodeURIComponent(id));
  const { remove } = useTickets(null);
  const router = useRouter();
  const sheet = useRef<HTMLDivElement>(null);
  const [saving, setSaving] = useState(false);

  if (t === undefined) return <main className="shell pb-28 pt-28" />;
  if (t === null) {
    return (
      <main className="shell pb-28 pt-40 text-center">
        <p className="eyebrow">Ticket</p>
        <h1 className="mt-5 text-4xl font-normal">Not in this browser</h1>
        <p className="mt-4 text-dim">Tickets are kept in the browser that booked them.</p>
        <Link href="/tickets" className="btn-primary mt-8">
          Your tickets
        </Link>
      </main>
    );
  }

  const ticket = t.pricePerSeat * t.seats;
  return (
    <main className="shell pb-28 pt-28">
      <Link href="/tickets" className="inline-flex items-center gap-2 text-sm text-dim hover:text-text">
        <ArrowLeft className="h-4 w-4" /> All tickets
      </Link>

      <header className="mx-auto max-w-[56rem] pb-10 pt-6 text-center">
        <p className="eyebrow">Booked · {t.reference}</p>
        <h1 className="mt-5 text-[clamp(2.25rem,5.5vw,4.25rem)] font-normal leading-[1.02] tracking-[-0.04em]">
          {t.from} → {t.to}
        </h1>
        <p className="mx-auto mt-5 max-w-[44rem] text-[clamp(1.05rem,1.6vw,1.25rem)] text-dim">
          {t.date} · {t.airline}. Your freeze paid {usd(t.holdValueAtBooking)} toward this ticket.
        </p>
      </header>

      <div ref={sheet} className="mx-auto grid max-w-[64rem] items-start gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <BoardingPass t={t} />

        <section className="card-muted px-7 py-7">
          <p className="label">What the freeze did</p>
          <dl className="mt-5 space-y-3 text-sm">
            {t.heldFare ? (
              <div className="flex justify-between">
                <dt className="text-dim">Fare when you froze</dt>
                <dd className="tabular-nums">{usd(t.heldFare)}</dd>
              </div>
            ) : null}
            {t.fareAtBooking ? (
              <div className="flex justify-between">
                <dt className="text-dim">Cheapest fare when you booked</dt>
                <dd className="tabular-nums">{usd(t.fareAtBooking)}</dd>
              </div>
            ) : null}
            <div className="flex justify-between">
              <dt className="text-dim">Ticket</dt>
              <dd className="tabular-nums">{usd(ticket)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-dim">Freeze paid</dt>
              <dd className="tabular-nums text-up">−{usd(t.holdValueAtBooking)}</dd>
            </div>
            <div className="flex justify-between border-t border-edge pt-3 text-base">
              <dt>You paid</dt>
              <dd className="tabular-nums">{usd(Math.max(0, ticket - t.holdValueAtBooking))}</dd>
            </div>
          </dl>
          <p className="mt-5 rounded-xl bg-up/10 px-3 py-2 text-sm text-up">Freezing saved you {usd(t.holdValueAtBooking)}.</p>
          <div data-no-pdf className="mt-6 space-y-3">
            <button
              type="button"
              className="btn-primary w-full py-3.5"
              disabled={saving}
              onClick={async () => {
                if (!sheet.current) return;
                setSaving(true);
                try {
                  await downloadTicketPdf(sheet.current, t);
                } finally {
                  setSaving(false);
                }
              }}
            >
              <Download className="h-4 w-4" /> {saving ? "Preparing PDF…" : "Download PDF"}
            </button>
            <button
              type="button"
              className="btn-ghost w-full py-3"
              onClick={() => {
                if (!window.confirm("Remove this ticket from this browser? The payment stays on chain.")) return;
                remove(t.id);
                router.push("/tickets");
              }}
            >
              <Trash2 className="h-4 w-4" /> Remove ticket
            </button>
          </div>
        </section>
      </div>
    </main>
  );
}

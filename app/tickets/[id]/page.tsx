"use client";

import Link from "next/link";
import { use, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Download, Trash2 } from "lucide-react";
import { BoardingPass } from "@/components/BookFlight";
import { useTicket, useTickets } from "@/lib/tickets";
import { downloadTicketPdf } from "@/lib/ticketPdf";

/** One booked ticket, with what the freeze did for it and a PDF to keep. */
export default function TicketPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const t = useTicket(decodeURIComponent(id));
  const { remove } = useTickets(null);
  const router = useRouter();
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
          {t.date} · {t.airline}
        </p>
      </header>

      <div className="mx-auto max-w-[44rem] space-y-8">
        <BoardingPass t={t} />

        <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
          <button
            type="button"
            className="btn-primary px-6 py-3.5"
            disabled={saving}
            onClick={async () => {
              setSaving(true);
              try {
                await downloadTicketPdf(t);
              } finally {
                setSaving(false);
              }
            }}
          >
            <Download className="h-4 w-4" /> {saving ? "Preparing PDF…" : "Download PDF"}
          </button>
          <button
            type="button"
            className="btn-ghost px-6 py-3"
            onClick={() => {
              if (!window.confirm("Remove this ticket from this browser? The payment stays on chain.")) return;
              remove(t.id);
              router.push("/tickets");
            }}
          >
            <Trash2 className="h-4 w-4" /> Remove ticket
          </button>
        </div>
      </div>
    </main>
  );
}

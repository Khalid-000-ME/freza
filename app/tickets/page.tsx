"use client";

import Link from "next/link";
import { BoardingPass } from "@/components/BookFlight";
import { PageHeader } from "@/components/PageHeader";
import { useTickets } from "@/lib/tickets";
import { useBurnerWallet } from "@/lib/useBurnerWallet";

/** Every ticket this wallet has booked in this browser. */
export default function TicketsPage() {
  const burner = useBurnerWallet({ storageKey: "freza-burner" });
  const { tickets } = useTickets(burner.publicKey?.toBase58() ?? null);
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
        <div className="grid gap-5 lg:grid-cols-2">
          {tickets.map((t) => (
            <div key={t.id} className="space-y-3">
              <BoardingPass t={t} />
              <Link href={`/tickets/${t.id}`} className="mono-link inline-block px-1">
                open ticket and PDF ↗
              </Link>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}

"use client";

import type { DemoTicket } from "./tickets";

const money = (n: number) => `$${n.toFixed(2)}`;

/** Draws the boarding pass as a one-page PDF and downloads it. */
export async function downloadTicketPdf(t: DemoTicket) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: [420, 640] });
  const W = 420;

  doc.setFillColor(244, 244, 242);
  doc.roundedRect(20, 20, W - 40, 600, 22, 22, "F");

  doc.setTextColor(110);
  doc.setFont("courier", "normal");
  doc.setFontSize(9);
  doc.text("FREZA  -  BOARDING PASS", 44, 58);
  doc.setTextColor(10);
  doc.text(t.reference, W - 44, 58, { align: "right" });

  doc.setFont("helvetica", "bold");
  doc.setFontSize(44);
  doc.setTextColor(10);
  doc.text(t.from, 44, 130);
  doc.text(t.to, W - 44, 130, { align: "right" });
  doc.setFont("courier", "normal");
  doc.setFontSize(12);
  doc.setTextColor(110);
  doc.text(t.departs.slice(11, 16), 44, 152);
  doc.text(t.arrives.slice(11, 16), W - 44, 152, { align: "right" });
  doc.setDrawColor(170);
  doc.line(196, 118, W - 196, 118);

  const field = (label: string, value: string, x: number, y: number) => {
    doc.setFont("courier", "normal");
    doc.setFontSize(8);
    doc.setTextColor(120);
    doc.text(label.toUpperCase(), x, y);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(13);
    doc.setTextColor(10);
    doc.text(doc.splitTextToSize(value, 160), x, y + 17);
  };

  doc.setLineDashPattern([3, 3], 0);
  doc.line(44, 185, W - 44, 185);
  doc.setLineDashPattern([], 0);

  field("Date", t.date, 44, 215);
  field("Flight", t.flightNumbers.join(" + "), 220, 215);
  field("Airline", t.airline, 44, 265);
  field("Seats", String(t.seats), 220, 265);
  field("Cabin", t.cabin.toLowerCase().replace("_", " "), 44, 315);
  field("Booking ref", t.reference, 220, 315);

  /* What the freeze did for this booking. */
  doc.setFillColor(230, 230, 225);
  doc.roundedRect(36, 360, W - 72, 190, 14, 14, "F");
  const row = (label: string, value: string, y: number, strong = false) => {
    doc.setFont("helvetica", strong ? "bold" : "normal");
    doc.setFontSize(strong ? 13 : 11);
    doc.setTextColor(strong ? 10 : 70);
    doc.text(label, 54, y);
    doc.text(value, W - 54, y, { align: "right" });
  };
  const ticket = t.pricePerSeat * t.seats;
  doc.setFont("courier", "normal");
  doc.setFontSize(8);
  doc.setTextColor(110);
  doc.text("WHAT THE FREEZE DID", 54, 386);
  if (t.heldFare) row("Fare when you froze", money(t.heldFare), 414);
  if (t.fareAtBooking) row("Cheapest fare when you booked", money(t.fareAtBooking), 436);
  row("Ticket", money(ticket), 458);
  row("Freeze paid", `-${money(t.holdValueAtBooking)}`, 480);
  doc.setDrawColor(190);
  doc.line(54, 494, W - 54, 494);
  row("You paid", money(Math.max(0, ticket - t.holdValueAtBooking)), 518, true);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(30, 140, 70);
  doc.text(`Freezing saved ${money(t.holdValueAtBooking)} on this booking.`, 54, 538);

  doc.setFont("courier", "normal");
  doc.setFontSize(7);
  doc.setTextColor(120);
  doc.text(`Payment ${t.signature.slice(0, 40)}...`, 44, 580);
  doc.text("Keep this PDF with your booking.", 44, 594);

  doc.save(`freza-ticket-${t.reference}.pdf`);
}

"use client";

import type { DemoTicket } from "./tickets";

const money = (n: number) => `$${n.toFixed(2)}`;

type RGB = [number, number, number];
const INK: RGB = [10, 10, 10];
const MUTED: RGB = [110, 110, 110];
const FAINT: RGB = [160, 160, 160];
const PAPER: RGB = [244, 244, 242];
const STUB: RGB = [230, 230, 225];
const GREEN: RGB = [21, 128, 61];

/**
 * A ticket as an ordinary A4 document: a page heading, the boarding pass drawn
 * with real text and shapes (a light pass, a notched tear-off stub and a
 * barcode), what the freeze did for the fare, and the payment record.
 */
export async function downloadTicketPdf(t: DemoTicket) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const W = 210;
  const M = 20; // page margin

  const color = (c: RGB) => doc.setTextColor(c[0], c[1], c[2]);
  const fill = (c: RGB) => doc.setFillColor(c[0], c[1], c[2]);
  const draw = (c: RGB) => doc.setDrawColor(c[0], c[1], c[2]);
  const label = (text: string, x: number, y: number, align: "left" | "right" = "left") => {
    doc.setFont("courier", "normal");
    doc.setFontSize(7.5);
    color(MUTED);
    doc.text(text.toUpperCase(), x, y, { align, charSpace: 0.4 });
  };
  const value = (text: string, x: number, y: number, size = 11, align: "left" | "right" = "left") => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(size);
    color(INK);
    doc.text(text, x, y, { align });
  };

  /* Page heading */
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  color(INK);
  doc.text("Freza", M, 24);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  color(MUTED);
  doc.text("Flight ticket", M + 19, 24);
  label(`Booking reference  ${t.reference}`, W - M, 24, "right");
  draw([225, 225, 225]);
  doc.setLineWidth(0.3);
  doc.line(M, 30, W - M, 30);

  /* The boarding pass: pass and stub, side by side */
  const top = 42;
  const H = 78;
  const stubW = 46;
  const cut = W - M - stubW; // x of the tear line
  fill(PAPER);
  doc.roundedRect(M, top, W - 2 * M, H, 5, 5, "F");
  fill(STUB);
  doc.roundedRect(cut, top, stubW, H, 5, 5, "F");
  doc.rect(cut, top, 6, H, "F"); // square off the stub's inner edge
  /* Notches where pass and stub meet */
  fill([255, 255, 255]);
  doc.circle(cut, top, 3.2, "F");
  doc.circle(cut, top + H, 3.2, "F");
  draw([190, 190, 185]);
  doc.setLineDashPattern([1.2, 1.2], 0);
  doc.line(cut, top + 5, cut, top + H - 5);
  doc.setLineDashPattern([], 0);

  /* Pass */
  const px = M + 9;
  const pr = cut - 9;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  color(INK);
  doc.text("Freza", px, top + 11);
  label("Boarding pass", pr, top + 11, "right");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(30);
  color(INK);
  doc.text(t.from, px, top + 32);
  doc.text(t.to, pr, top + 32, { align: "right" });
  doc.setFont("courier", "normal");
  doc.setFontSize(9);
  color(MUTED);
  doc.text(t.departs.slice(11, 16), px, top + 39);
  doc.text(t.arrives.slice(11, 16), pr, top + 39, { align: "right" });
  /* Dashed flight path between the airports */
  draw(FAINT);
  doc.setLineDashPattern([1, 1], 0);
  const mid = top + 26;
  doc.line(px + 30, mid, pr - 30, mid);
  doc.setLineDashPattern([], 0);
  fill(INK);
  const cx = (px + pr) / 2;
  doc.triangle(cx - 2.2, mid - 1.8, cx - 2.2, mid + 1.8, cx + 2.6, mid, "F");

  label("Date", px, top + 52);
  value(t.date, px, top + 58);
  label("Flight", px + 34, top + 52);
  value(t.flightNumbers.join(" + "), px + 34, top + 58);
  label("Seats", pr, top + 52, "right");
  value(String(t.seats), pr, top + 58, 11, "right");

  fill([232, 232, 229]);
  doc.roundedRect(px - 2, top + 63, pr - px + 4, 9, 2, 2, "F");
  const ticket = t.pricePerSeat * t.seats;
  const paid = Math.max(0, ticket - t.holdValueAtBooking);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  color(MUTED);
  doc.text(`Ticket ${money(ticket)}`, px + 1, top + 68.8);
  color(GREEN);
  doc.text(`- ${money(t.holdValueAtBooking)}`, px + 24, top + 68.8);
  doc.setFont("helvetica", "bold");
  color(INK);
  doc.text(`You paid ${money(paid)}`, pr - 1, top + 68.8, { align: "right" });

  /* Stub */
  const sx = cut + 8;
  label("Ref", sx, top + 11);
  doc.setFont("courier", "bold");
  doc.setFontSize(13);
  color(INK);
  doc.text(t.reference, sx, top + 18, { charSpace: 0.6 });
  label("Saved", sx, top + 29);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  color(GREEN);
  doc.text(money(t.holdValueAtBooking), sx, top + 36);
  /* Barcode from the payment signature, so every ticket's differs */
  fill(INK);
  let bx = sx;
  for (const ch of t.signature.slice(0, 40)) {
    const w = 0.25 + (ch.charCodeAt(0) % 4) * 0.22;
    if (bx + w > W - M - 7) break;
    doc.rect(bx, top + 46, w, 16, "F");
    bx += w + 0.45;
  }
  doc.setFont("courier", "normal");
  doc.setFontSize(6.5);
  color(MUTED);
  doc.text(t.airline.length > 26 ? `${t.airline.slice(0, 25)}…` : t.airline, sx, top + 70);

  /* What the freeze did */
  let y = top + H + 20;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  color(INK);
  doc.text("What the freeze did", M, y);
  y += 9;
  const rows: Array<[string, string, RGB?]> = [];
  if (t.heldFare) rows.push(["Fare when you froze", money(t.heldFare)]);
  if (t.fareAtBooking) rows.push(["Cheapest fare when you booked", money(t.fareAtBooking)]);
  rows.push(["Ticket", money(ticket)]);
  rows.push(["Freeze paid", `- ${money(t.holdValueAtBooking)}`, GREEN]);
  draw([225, 225, 225]);
  for (const [k, v, c] of rows) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10.5);
    color(MUTED);
    doc.text(k, M, y);
    color(c ?? INK);
    doc.text(v, W - M, y, { align: "right" });
    doc.line(M, y + 3.5, W - M, y + 3.5);
    y += 10;
  }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  color(INK);
  doc.text("You paid", M, y + 1);
  doc.text(money(paid), W - M, y + 1, { align: "right" });
  y += 10;
  fill([236, 247, 240]);
  doc.roundedRect(M, y, W - 2 * M, 11, 2.5, 2.5, "F");
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  color(GREEN);
  doc.text(`Freezing saved you ${money(t.holdValueAtBooking)} on this booking.`, M + 5, y + 7.2);

  /* Details */
  y += 26;
  label("Passenger seats", M, y);
  value(String(t.seats), M, y + 6, 10);
  label("Cabin", M + 50, y);
  value(t.cabin.toLowerCase().replace("_", " "), M + 50, y + 6, 10);
  label("Booked", M + 100, y);
  value(new Date(t.bookedAt * 1000).toISOString().slice(0, 10), M + 100, y + 6, 10);

  /* Footer */
  draw([225, 225, 225]);
  doc.line(M, 270, W - M, 270);
  label("Payment record", M, 277);
  doc.setFont("courier", "normal");
  doc.setFontSize(7);
  color(MUTED);
  doc.text(doc.splitTextToSize(t.signature, W - 2 * M), M, 282);

  doc.setProperties({ title: `Freza ticket ${t.reference}` });
  doc.save(`freza-ticket-${t.reference}.pdf`);
}

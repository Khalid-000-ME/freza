"use client";

import type { jsPDF as JsPDF } from "jspdf";
import type { DemoTicket } from "./tickets";

type RGB = [number, number, number];
const INK: RGB = [12, 12, 12];
const MUTED: RGB = [105, 105, 105];
const RULE: RGB = [222, 222, 222];
const PAPER: RGB = [247, 247, 245];
const STUB: RGB = [234, 234, 230];

const money = (n: number) => `$${n.toFixed(2)}`;
const hhmm = (s: string) => s.slice(11, 16);
const day = (s: string) => s.slice(0, 10);

/** A plane seen from above, nose pointing right, centred on (cx, cy). */
function plane(doc: JsPDF, cx: number, cy: number, s: number) {
  const top: Array<[number, number]> = [
    [10, 0], [8.6, -0.9], [2.4, -1.1], [-2.6, -8.4], [-4.8, -8.4], [-1.9, -1.1],
    [-6.6, -1.1], [-8.6, -3.8], [-10.2, -3.8], [-9.2, 0],
  ];
  const pts = [...top, ...top.slice(1, -1).reverse().map(([x, y]) => [x, -y] as [number, number])];
  const abs = pts.map(([x, y]) => [cx + x * s, cy + y * s]);
  const rel = abs.slice(1).map(([x, y], i) => [x - abs[i][0], y - abs[i][1]]);
  doc.lines(rel, abs[0][0], abs[0][1], [1, 1], "F", true);
}

/** The Freza snowflake in white strokes, centred on (cx, cy). */
function snowflake(doc: JsPDF, cx: number, cy: number, r: number) {
  doc.setDrawColor(255, 255, 255);
  doc.setLineWidth(r * 0.14);
  doc.setLineCap("round");
  for (const deg of [90, 30, -30]) {
    const a = (deg * Math.PI) / 180;
    const dx = Math.cos(a), dy = Math.sin(a);
    doc.line(cx - dx * r, cy - dy * r, cx + dx * r, cy + dy * r);
    for (const end of [1, -1]) {
      const ex = cx + dx * r * 0.62 * end, ey = cy + dy * r * 0.62 * end;
      for (const side of [1, -1]) {
        const b = a + side * (Math.PI / 4) + (end < 0 ? Math.PI : 0);
        doc.line(ex, ey, ex + Math.cos(b) * r * 0.32, ey + Math.sin(b) * r * 0.32);
      }
    }
  }
  doc.setLineCap("butt");
}

/**
 * An electronic ticket on a plain A4 page: the boarding pass, the flight and
 * booking details, the fare, and the payment record. Nothing else.
 */
export async function downloadTicketPdf(t: DemoTicket) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const W = 210;
  const M = 18;

  const color = (c: RGB) => doc.setTextColor(c[0], c[1], c[2]);
  const fill = (c: RGB) => doc.setFillColor(c[0], c[1], c[2]);
  const draw = (c: RGB) => doc.setDrawColor(c[0], c[1], c[2]);
  const label = (text: string, x: number, y: number, align: "left" | "right" = "left") => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    color(MUTED);
    doc.text(text.toUpperCase(), x, y, { align, charSpace: 0.35 });
  };
  const value = (text: string, x: number, y: number, size = 10.5, align: "left" | "right" = "left", bold = false) => {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(size);
    color(INK);
    doc.text(text, x, y, { align });
  };

  /* Heading */
  value("Freza", M, 22, 17, "left", true);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  color(MUTED);
  doc.text("Electronic ticket", M, 28);
  label("Booking reference", W - M, 18, "right");
  doc.setFont("courier", "bold");
  doc.setFontSize(18);
  color(INK);
  doc.text(t.reference, W - M, 26, { align: "right", charSpace: 1 });
  draw(RULE);
  doc.setLineWidth(0.3);
  doc.line(M, 34, W - M, 34);

  /* Boarding pass: black brand panel, pass, tear-off stub */
  const top = 44;
  const H = 70;
  const brandW = 20;
  const stubW = 44;
  const left = M;
  const right = W - M;
  const cut = right - stubW;

  fill(PAPER);
  doc.roundedRect(left, top, right - left, H, 4, 4, "F");
  fill(STUB);
  doc.roundedRect(cut, top, stubW, H, 4, 4, "F");
  doc.rect(cut, top, 5, H, "F");
  fill(INK);
  doc.roundedRect(left, top, brandW, H, 4, 4, "F");
  doc.rect(left + brandW - 5, top, 5, H, "F");
  snowflake(doc, left + brandW / 2, top + 14, 4.2);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(255, 255, 255);
  doc.text("FREZA", left + brandW / 2 + 1.2, top + H - 8, { angle: 90, charSpace: 1.2 });

  /* notches and tear line */
  fill([255, 255, 255]);
  doc.circle(cut, top, 3, "F");
  doc.circle(cut, top + H, 3, "F");
  draw([185, 185, 180]);
  doc.setLineDashPattern([1.2, 1.2], 0);
  doc.line(cut, top + 5, cut, top + H - 5);
  doc.setLineDashPattern([], 0);

  const px = left + brandW + 9;
  const pr = cut - 9;
  label("Boarding pass", px, top + 10);
  label(t.airline.length > 24 ? `${t.airline.slice(0, 23)}…` : t.airline, pr, top + 10, "right");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(30);
  color(INK);
  doc.text(t.from, px, top + 29);
  doc.text(t.to, pr, top + 29, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  color(MUTED);
  doc.text(hhmm(t.departs), px, top + 36);
  doc.text(hhmm(t.arrives), pr, top + 36, { align: "right" });

  const mid = top + 25;
  const cx = (px + pr) / 2;
  draw([200, 200, 200]);
  doc.setLineDashPattern([0.8, 1.2], 0);
  doc.line(px + 27, mid, cx - 6, mid);
  doc.line(cx + 6, mid, pr - 27, mid);
  doc.setLineDashPattern([], 0);
  fill(INK);
  plane(doc, cx, mid, 0.42);

  const fy = top + 50;
  const cols = [px, px + 30, px + 62];
  label("Date", cols[0], fy);
  value(day(t.departs) || t.date, cols[0], fy + 6);
  label("Flight", cols[1], fy);
  value(t.flightNumbers.join(" + "), cols[1], fy + 6);
  label("Cabin", cols[2], fy);
  value(t.cabin.charAt(0) + t.cabin.slice(1).toLowerCase().replace("_", " "), cols[2], fy + 6);
  label("Seats", pr, fy, "right");
  value(String(t.seats), pr, fy + 6, 10.5, "right");

  const sx = cut + 8;
  label("Ref", sx, top + 10);
  doc.setFont("courier", "bold");
  doc.setFontSize(12);
  color(INK);
  doc.text(t.reference, sx, top + 17, { charSpace: 0.6 });
  label("Route", sx, top + 27);
  value(`${t.from} - ${t.to}`, sx, top + 33, 10.5, "left", true);
  fill(INK);
  let bx = sx;
  for (const ch of t.signature.slice(0, 48)) {
    const w = 0.22 + (ch.charCodeAt(0) % 4) * 0.2;
    if (bx + w > right - 7) break;
    doc.rect(bx, top + 42, w, 18, "F");
    bx += w + 0.42;
  }

  /* Flight details */
  let y = top + H + 18;
  value("Flight details", M, y, 12, "left", true);
  y += 4;
  const table = (rows: Array<[string, string]>) => {
    for (const [k, v] of rows) {
      y += 8.5;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      color(MUTED);
      doc.text(k, M, y);
      color(INK);
      doc.text(v, W - M, y, { align: "right" });
      draw(RULE);
      doc.line(M, y + 3.2, W - M, y + 3.2);
    }
  };
  table([
    ["Route", `${t.from} to ${t.to}`],
    ["Airline", t.airline],
    ["Flight", t.flightNumbers.join(" + ")],
    ["Departs", `${day(t.departs)} ${hhmm(t.departs)}`],
    ["Arrives", `${day(t.arrives)} ${hhmm(t.arrives)}`],
    ["Cabin", t.cabin.charAt(0) + t.cabin.slice(1).toLowerCase().replace("_", " ")],
    ["Seats", String(t.seats)],
  ]);

  y += 16;
  value("Booking", M, y, 12, "left", true);
  y += 4;
  table([
    ["Booking reference", t.reference],
    ["Date of issue", new Date(t.bookedAt * 1000).toISOString().slice(0, 10)],
    ["Fare", money(t.pricePerSeat * t.seats)],
  ]);

  /* Footer */
  draw(RULE);
  doc.line(M, 272, W - M, 272);
  label("Payment record", M, 278);
  doc.setFont("courier", "normal");
  doc.setFontSize(6.8);
  color(MUTED);
  doc.text(doc.splitTextToSize(t.signature, W - 2 * M), M, 283);

  doc.setProperties({ title: `Freza e-ticket ${t.reference}` });
  doc.save(`freza-ticket-${t.reference}.pdf`);
}

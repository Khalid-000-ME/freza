"use client";

import type { DemoTicket } from "./tickets";

/**
 * Saves the ticket exactly as it looks on screen: the element is drawn to an
 * image at twice its size and placed on a PDF page of the same shape.
 * Anything marked data-no-pdf (such as the download button) is left out.
 */
export async function downloadTicketPdf(node: HTMLElement, t: DemoTicket) {
  const [{ toPng }, { jsPDF }] = await Promise.all([import("html-to-image"), import("jspdf")]);
  /* Take the buttons out of the layout first, so the cards close up around them. */
  const hidden = Array.from(node.querySelectorAll<HTMLElement>("[data-no-pdf]"));
  hidden.forEach((el) => (el.style.display = "none"));
  const pad = 32;
  const w = node.offsetWidth + pad * 2;
  const h = node.offsetHeight + pad * 2;
  const png = await toPng(node, {
    pixelRatio: 2,
    backgroundColor: "#050505",
    cacheBust: true,
    filter: (el) => !(el instanceof HTMLElement && el.dataset.noPdf !== undefined),
    style: { padding: `${pad}px`, margin: "0", boxSizing: "content-box" },
    width: w,
    height: h,
  }).finally(() => hidden.forEach((el) => (el.style.display = "")));
  const doc = new jsPDF({ unit: "px", format: [w, h], orientation: w > h ? "landscape" : "portrait", hotfixes: ["px_scaling"] });
  doc.addImage(png, "PNG", 0, 0, w, h);
  doc.setProperties({ title: `Freza ticket ${t.reference}` });
  doc.save(`freza-ticket-${t.reference}.pdf`);
}

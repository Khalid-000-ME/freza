import { ImageResponse } from "next/og";
import { BRAND } from "@/config/brand";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = `${BRAND.name} — ${BRAND.tagline}`;

/** Rendered at build time so the card carries real type, not a bitmap guess. */
export default function OpengraphImage() {
  const rungs = [560, 455, 350, 245, 140];

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#07090d",
          padding: 72,
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {rungs.map((w) => (
            <div key={w} style={{ width: w, height: 18, background: "#4cc9f0", borderRadius: 2 }} />
          ))}
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 104, color: "#e8edf4", letterSpacing: -3, fontWeight: 700 }}>
            {BRAND.name}
          </div>
          <div style={{ fontSize: 34, color: "#98a4b4", marginTop: 8, maxWidth: 940 }}>
            {BRAND.tagline}
          </div>
          <div style={{ fontSize: 24, color: "#5e6b7c", marginTop: 24 }}>
            Fare holds built on pm-AMM · Solana devnet
          </div>
        </div>
      </div>
    ),
    size,
  );
}

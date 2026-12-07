import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

const arm = '<path d="M12 4.5v15"/><path d="M9.8 6.3 12 8.2l2.2-1.9M9.8 17.7 12 15.8l2.2 1.9"/>';
const flake = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><g stroke="#fff" stroke-width="1.6" stroke-linecap="round" fill="none">${[0, 60, 120]
  .map((r) => `<g transform="rotate(${r} 12 12)">${arm}</g>`)
  .join("")}</g></svg>`;

/** The snowflake from public/logo.svg, at touch-icon size. */
export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", background: "#000", display: "flex", alignItems: "center", justifyContent: "center" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img width={132} height={132} alt="" src={`data:image/svg+xml;base64,${Buffer.from(flake).toString("base64")}`} />
      </div>
    ),
    size,
  );
}

import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/** Same ladder geometry as public/logo.svg, at touch-icon size. */
export default function AppleIcon() {
  const rungs = [124, 101, 78, 55];
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          background: "#07090d",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          gap: 13,
          paddingLeft: 28,
        }}
      >
        {rungs.map((w) => (
          <div key={w} style={{ width: w, height: 18, background: "#4cc9f0", borderRadius: 2 }} />
        ))}
      </div>
    ),
    size,
  );
}

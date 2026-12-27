import { ImageResponse } from "next/og";

// The preview card shown when the link is shared (Slack, Teams, LinkedIn, X). Built at build time.
export const alt = "Planning Poker: free planning poker with roles, no sign-up";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const card = (value: string, rotate: number, lift: number) => (
  <div
    style={{
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      width: 120,
      height: 168,
      margin: "0 10px",
      borderRadius: 18,
      border: "6px solid #4f46e5",
      background: "white",
      color: "#4f46e5",
      fontSize: 64,
      fontWeight: 700,
      transform: `rotate(${rotate}deg) translateY(${lift}px)`,
    }}
  >
    {value}
  </div>
);

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(135deg, #eef2ff 0%, #ffffff 60%)",
          color: "#18181b",
        }}
      >
        <div style={{ display: "flex", marginBottom: 48 }}>
          {card("3", -10, 0)}
          {card("5", 0, -12)}
          {card("8", 10, 0)}
        </div>
        <div style={{ fontSize: 84, fontWeight: 700, letterSpacing: -2 }}>Planning Poker</div>
        <div style={{ fontSize: 40, color: "#52525b", marginTop: 16 }}>
          Free planning poker with roles. No sign-up.
        </div>
      </div>
    ),
    size,
  );
}

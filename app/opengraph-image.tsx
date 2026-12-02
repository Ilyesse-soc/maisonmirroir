import { ImageResponse } from "next/og";

export const alt = "Maison Miroir - tote bags et modest fashion";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#f8f5f0",
          color: "#2c2416",
          fontFamily: "Georgia, serif",
        }}
      >
        <div
          style={{
            width: "90%",
            height: "82%",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            border: "2px solid #c9a227",
          }}
        >
          <div
            style={{
              fontSize: 64,
              letterSpacing: 12,
              textTransform: "uppercase",
            }}
          >
            Maison Miroir
          </div>
          <div
            style={{
              marginTop: 28,
              color: "#8c6d14",
              fontSize: 28,
              letterSpacing: 5,
              textTransform: "uppercase",
            }}
          >
            Tote Bags &amp; Modest Fashion
          </div>
          <div
            style={{
              marginTop: 22,
              color: "#5a4a2e",
              fontSize: 20,
              letterSpacing: 4,
            }}
          >
            For Modest Girls
          </div>
        </div>
      </div>
    ),
    size,
  );
}

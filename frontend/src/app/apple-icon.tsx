import { ImageResponse } from "next/og";
import { LotusBloom } from "@/components/shared/lotus-bloom";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    <div style={{
      display: "flex", alignItems: "center", justifyContent: "center",
      width: "100%", height: "100%", background: "#10243b", color: "#f6f1e7",
    }}>
      <LotusBloom size={135} />
    </div>,
    size,
  );
}

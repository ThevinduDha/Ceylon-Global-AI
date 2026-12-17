"use client";

import { ImageOff } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import type { PublicImage } from "./portfolio-contract";

export function ShowcasePhoto({ image, alt, unavailable, eager }: {
  image: Omit<PublicImage, "asset_id"> & { src: string }; alt: string; unavailable: string; eager?: boolean;
}) {
  const [failedSource, setFailedSource] = useState<string>();
  if (failedSource === image.src) {
    return <div className="showcase-photo-fallback">
      <ImageOff aria-hidden="true" className="size-5" /><p>{unavailable}</p>
    </div>;
  }
  return <Image unoptimized src={image.src} width={image.width} height={image.height}
    alt={image.alt_text ?? alt} loading={eager ? "eager" : "lazy"} fetchPriority={eager ? "high" : undefined}
    onError={() => setFailedSource(image.src)} />;
}

"use client";

import { ImageOff } from "lucide-react";
import Image from "next/image";
import { useState, type KeyboardEvent } from "react";

import { cn } from "@/lib/utils";
import { productImageHref, type ProductImage } from "./product-contract";

export function ProductPhoto({ src, alt, unavailable, className, fit = "cover", eager = false, sizes, decorative = false }: {
  src?: string; alt: string; unavailable: string; className?: string; fit?: "cover" | "contain";
  eager?: boolean; sizes: string; decorative?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  return (
    <div className={cn("relative grid overflow-hidden bg-muted/75", className)} aria-hidden={decorative || undefined}>
      {!src || failed ? (
        <div className="m-auto flex flex-col items-center gap-2 px-2 py-3 text-center text-xs text-muted-foreground">
          <ImageOff aria-hidden="true" className="size-5" />
          <span>{unavailable}</span>
        </div>
      ) : (
        <Image unoptimized fill src={src} alt={alt} sizes={sizes} loading={eager ? "eager" : "lazy"}
          className={fit === "contain" ? "object-contain" : "object-cover"} onError={() => setFailed(true)} />
      )}
    </div>
  );
}

export function ProductGallery({ productId, images, labels }: {
  productId: string; images: Pick<ProductImage, "id" | "alt_text">[];
  labels: { gallery: string; unavailable: string; photos: string[]; choices: string[]; positions: string[] };
}) {
  const [selected, setSelected] = useState(0);
  const index = selected < images.length ? selected : 0;
  const photo = images[index];

  function move(event: KeyboardEvent<HTMLButtonElement>, position: number) {
    let next: number;
    if (event.key === "Home") next = 0;
    else if (event.key === "End") next = images.length - 1;
    else if (event.key === "ArrowLeft") next = (position + images.length - 1) % images.length;
    else if (event.key === "ArrowRight") next = (position + 1) % images.length;
    else return;
    event.preventDefault();
    const buttons = event.currentTarget.closest("[data-gallery-choices]")?.querySelectorAll("button");
    buttons?.[next]?.focus();
    setSelected(next);
  }

  return (
    <section aria-label={labels.gallery} className="min-w-0 space-y-3">
      <ProductPhoto key={photo?.id} src={photo && productImageHref(productId, photo.id)}
        alt={photo?.alt_text || labels.photos[index] || ""} unavailable={labels.unavailable}
        fit="contain" eager sizes="(min-width: 1280px) 44vw, (min-width: 1024px) 48vw, 100vw"
        className="aspect-[5/4] rounded-xl border" />
      {images.length > 1 && (
        <div className="space-y-2">
          <div data-gallery-choices className="flex flex-wrap gap-2">
            {images.map((item, position) => (
              <button key={item.id} type="button" aria-label={labels.choices[position]} aria-pressed={index === position}
                onClick={() => setSelected(position)} onKeyDown={(event) => move(event, position)}
                className="w-15 cursor-pointer rounded-lg border-2 border-transparent p-0.5 outline-offset-3 focus-visible:outline-2 focus-visible:outline-ring aria-pressed:border-primary">
                <ProductPhoto src={productImageHref(productId, item.id)} alt="" decorative unavailable=""
                  sizes="64px" className="aspect-square rounded-sm" />
              </button>
            ))}
          </div>
          <p aria-live="polite" className="text-xs text-muted-foreground">{labels.positions[index]}</p>
        </div>
      )}
    </section>
  );
}

"use client";

import { Image as ImageIcon } from "lucide-react";
import Image from "next/image";
import { useState, type KeyboardEvent, type ReactNode } from "react";

import { cn } from "@/lib/utils";
import { productImageHref, type ProductImage } from "./product-contract";

export function ProductPhoto({ src, alt, unavailable, className, fit = "cover", eager = false, sizes, decorative = false, onUnavailable }: {
  src?: string; alt: string; unavailable: string; className?: string; fit?: "cover" | "contain";
  eager?: boolean; sizes: string; decorative?: boolean; onUnavailable?: () => void;
}) {
  const [result, setResult] = useState<{ source: string; state: "loaded" | "failed" }>();
  const state = result?.source === src ? result?.state : undefined;
  return (
    <div className={cn("atelier-photo relative grid overflow-hidden", className)} aria-hidden={decorative || undefined}
      aria-busy={Boolean(src && !state) || undefined}>
      {!src || state === "failed" ? (
        <div className="atelier-placeholder grid size-full place-items-center text-center text-xs text-muted-foreground">
          <div className="flex max-w-full flex-col items-center gap-2.5 p-3">
            <span className="grid size-10 place-items-center rounded-md border border-current/40" aria-hidden="true">
              <ImageIcon className="size-4" strokeWidth={1.5} />
            </span>
            {unavailable && <span>{unavailable}</span>}
          </div>
        </div>
      ) : <>
        {!state && <span aria-hidden="true" className="absolute inset-0 grid place-items-center bg-muted text-muted-foreground">
          <ImageIcon className="size-5 motion-safe:animate-pulse" strokeWidth={1.5} />
        </span>}
        <Image unoptimized fill src={src} alt={alt} sizes={sizes} loading={eager ? "eager" : "lazy"} fetchPriority={eager ? "high" : undefined}
          className={fit === "contain" ? "object-contain" : "object-cover"}
          onLoad={() => setResult({ source: src, state: "loaded" })}
          onError={() => { setResult({ source: src, state: "failed" }); onUnavailable?.(); }} />
      </>}
    </div>
  );
}

export function ProductGallery({ productId, images, labels, footer, selection }: {
  productId: string; images: Pick<ProductImage, "id" | "alt_text">[];
  labels: { gallery: string; unavailable: string; photos: string[]; choices: string[]; positions: string[] };
  footer?: ReactNode;
  selection?: { index: number; change: (index: number) => void; disabled?: boolean; unavailable?: (id: string) => void };
}) {
  const [selected, setSelected] = useState(0);
  const active = selection?.index ?? selected;
  const index = active >= 0 && active < images.length ? active : 0;
  const photo = images[index];
  const select = selection?.change ?? setSelected;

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
    select(next);
  }

  return (
    <section aria-label={labels.gallery} className="min-w-0 space-y-3">
      <ProductPhoto key={photo?.id} src={photo && productImageHref(productId, photo.id)}
        alt={photo?.alt_text || labels.photos[index] || ""} unavailable={labels.unavailable}
        fit="contain" eager sizes="(min-width: 1280px) 44vw, (min-width: 1024px) 48vw, 100vw"
        className="aspect-[5/4] rounded-md ring-1 ring-inset ring-border"
        onUnavailable={photo && selection?.unavailable ? () => selection.unavailable?.(photo.id) : undefined} />
      {images.length > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div data-gallery-choices className="flex flex-wrap gap-2">
            {images.map((item, position) => (
              <button key={item.id} type="button" aria-label={labels.choices[position]} aria-pressed={index === position}
                disabled={selection?.disabled} onClick={() => select(position)} onKeyDown={(event) => move(event, position)}
                className="w-14 cursor-pointer rounded-md border border-border p-0.5 outline-offset-3 hover:border-input focus-visible:outline-2 focus-visible:outline-ring aria-pressed:border-primary aria-pressed:ring-1 aria-pressed:ring-primary">
                <ProductPhoto src={productImageHref(productId, item.id)} alt="" decorative unavailable=""
                  sizes="64px" className="aspect-square rounded-sm" />
              </button>
            ))}
          </div>
          <p aria-live="polite" className="text-xs text-muted-foreground">{labels.positions[index]}</p>
        </div>
      )}
      {footer}
    </section>
  );
}

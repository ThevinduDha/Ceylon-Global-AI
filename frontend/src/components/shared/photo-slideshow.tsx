"use client";

import useEmblaCarousel from "embla-carousel-react";
import { ArrowLeft, ArrowRight, ImageOff, Pause, Play } from "lucide-react";
import Image, { type StaticImageData } from "next/image";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type SlideshowPhoto = {
  id: string;
  image?: StaticImageData;
  position?: string;
  alt: string;
  title: string;
  description: string;
  credit?: { author: string; source: string; license: string; licenseUrl: string };
};

type PhotoSlideshowProps = {
  slides: readonly SlideshowPhoto[];
  label: string;
  sizes: string;
  autoplay?: boolean;
  prioritizeFirstImage?: boolean;
};

const reducedQuery = "(prefers-reduced-motion: reduce)";
const interval = 7000;
const conservativeServerSnapshot = () => true;
const defaultMotionSnapshot = () => false;

function subscribeMotion(change: () => void) {
  const media = window.matchMedia(reducedQuery);
  media.addEventListener("change", change);
  return () => media.removeEventListener("change", change);
}

function subscribeVisibility(change: () => void) {
  document.addEventListener("visibilitychange", change);
  return () => document.removeEventListener("visibilitychange", change);
}

export function PhotoSlideshow({
  slides,
  label,
  sizes,
  autoplay = false,
  prioritizeFirstImage = false,
}: PhotoSlideshowProps) {
  const t = useTranslations("Slideshow");
  const viewportId = useId();
  const [viewport, embla] = useEmblaCarousel({
    loop: slides.length > 1,
    duration: 20,
    breakpoints: { [reducedQuery]: { duration: 0, watchDrag: false } },
  });
  const subscribe = useCallback((change: () => void) => {
    embla?.on("select", change).on("reInit", change);
    return () => { embla?.off("select", change).off("reInit", change); };
  }, [embla]);
  const selected = useSyncExternalStore(subscribe, () => embla?.selectedScrollSnap() ?? 0, () => 0);
  const reduced = useSyncExternalStore(
    subscribeMotion,
    () => window.matchMedia(reducedQuery).matches,
    defaultMotionSnapshot,
  );
  const hidden = useSyncExternalStore(subscribeVisibility, () => document.hidden, conservativeServerSnapshot);
  const [rotation, setRotation] = useState(autoplay);
  const [hovered, setHovered] = useState(false);
  const hasDragged = useRef(false);
  const [seen, setSeen] = useState<ReadonlySet<string>>(() => new Set());
  const [failed, setFailed] = useState<ReadonlySet<StaticImageData>>(() => new Set());
  const multiple = slides.length > 1;
  const rotating = multiple && rotation && !reduced && !hidden && !hovered;

  useEffect(() => {
    if (!embla) return;
    const stop = () => {
      setRotation(false);
      hasDragged.current = true;
    };
    embla.on("pointerDown", stop);
    return () => { embla.off("pointerDown", stop); };
  }, [embla]);

  useEffect(() => {
    if (!embla) return;
    const remember = (indices: number[]) => {
      const ids = indices.map((index) => slides[index]?.id).filter((id) => id !== undefined);
      setSeen((previous) => ids.every((id) => previous.has(id)) ? previous : new Set([...previous, ...ids]));
    };
    const rememberSelected = () => remember([embla.selectedScrollSnap()]);
    const rememberVisible = () => {
      if (hasDragged.current) remember(embla.slidesInView());
    };
    embla.on("select", rememberSelected).on("slidesInView", rememberVisible);
    return () => { embla.off("select", rememberSelected).off("slidesInView", rememberVisible); };
  }, [embla, slides]);

  useEffect(() => {
    if (!embla || !rotating) return;
    const timer = window.setTimeout(() => {
      if (!document.hidden && !window.matchMedia(reducedQuery).matches) embla.scrollNext();
    }, interval);
    return () => window.clearTimeout(timer);
  }, [embla, rotating, selected]);

  function move(direction: "prev" | "next") {
    setRotation(false);
    if (direction === "prev") embla?.scrollPrev(reduced);
    else embla?.scrollNext(reduced);
  }

  const current = slides[selected] ?? slides[0];
  if (!current) return null;

  return (
    <section
      aria-label={label}
      aria-roledescription={t("carousel")}
      className="min-w-0 border-y bg-card"
      onPointerEnter={(event) => { if (event.pointerType === "mouse") setHovered(true); }}
      onPointerLeave={(event) => { if (event.pointerType === "mouse") setHovered(false); }}
      onFocusCapture={(event) => {
        if (event.target.matches(":focus-visible")) setRotation(false);
      }}
    >
      {multiple && (
        <div className="flex items-center justify-between gap-2 border-b px-2 py-1 sm:px-4">
          <Button type="button" variant="ghost" size="icon" disabled={!embla || reduced}
            title={reduced ? t("reduced") : rotation ? t("pause") : t("play")}
            aria-label={reduced ? t("reduced") : rotation ? t("pause") : t("play")}
            onClick={() => setRotation((value) => !value)}>
            {rotation && !reduced ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
          </Button>
          <div className="flex items-center gap-1">
            <Button type="button" variant="outline" size="icon" disabled={!embla} aria-label={t("previous")} aria-controls={viewportId} onClick={() => move("prev")}>
              <ArrowLeft aria-hidden="true" />
            </Button>
            <Button type="button" variant="outline" size="icon" disabled={!embla} aria-label={t("next")} aria-controls={viewportId} onClick={() => move("next")}>
              <ArrowRight aria-hidden="true" />
            </Button>
          </div>
        </div>
      )}

      <div
        id={viewportId}
        ref={viewport}
        className="overflow-hidden bg-brand-band"
        tabIndex={multiple && embla ? 0 : undefined}
        role="group"
        aria-label={t("viewport")}
        onKeyDown={(event) => {
          if (!multiple || !embla || event.target !== event.currentTarget) return;
          if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
            event.preventDefault();
            move(event.key === "ArrowLeft" ? "prev" : "next");
          }
        }}
      >
        <div className="flex touch-pan-y touch-pinch-zoom">
          {slides.map((slide, index) => (
            <div
              key={slide.id}
              role="group"
              aria-roledescription={t("slide")}
              aria-label={t("position", { index: index + 1, count: slides.length })}
              aria-hidden={index !== selected}
              className="relative aspect-[4/3] min-w-0 shrink-0 basis-full sm:aspect-[16/8] xl:aspect-[16/7]"
            >
              {!slide.image || failed.has(slide.image) ? (
                <div className="absolute inset-0 grid place-content-center gap-3 p-5 text-center text-brand-band-foreground">
                  <ImageOff aria-hidden="true" className="mx-auto size-6 text-accent" />
                  <p>{t("unavailable")}</p>
                </div>
              ) : (index === 0 || index === selected || seen.has(slide.id)) && (
                <Image
                  src={slide.image}
                  alt={slide.alt}
                  fill
                  sizes={sizes}
                  loading={index === 0 && prioritizeFirstImage ? "eager" : "lazy"}
                  fetchPriority={index === 0 && prioritizeFirstImage ? "high" : undefined}
                  draggable={false}
                  className="object-cover"
                  style={{ objectPosition: slide.position }}
                  onError={() => {
                    const image = slide.image;
                    if (image) setFailed((previous) => new Set(previous).add(image));
                  }}
                />
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="grid gap-x-6 gap-y-2 px-4 py-3 sm:px-6 md:grid-cols-[minmax(0,1fr)_auto]">
        <div className="grid min-w-0">
          {slides.map((slide, index) => (
            <div key={slide.id} aria-hidden={index !== selected} className={cn("col-start-1 row-start-1", index !== selected && "invisible")}>
              <p className="font-semibold">{slide.title}</p>
              <p className="mt-1 max-w-prose text-sm/relaxed text-muted-foreground">{slide.description}</p>
              {slide.credit && <p className="mt-2 text-xs/relaxed text-muted-foreground">
                <a href={slide.credit.source} className="underline underline-offset-2">{slide.credit.author}</a>
                {" · "}
                <a href={slide.credit.licenseUrl} className="underline underline-offset-2">{slide.credit.license}</a>
              </p>}
            </div>
          ))}
        </div>
        {multiple && (
          <div role="group" aria-label={t("indicators")} className="flex flex-wrap items-start">
            {slides.map((slide, index) => (
              <Button key={slide.id} type="button" variant="ghost" size="icon" disabled={!embla}
                aria-label={t("show", { index: index + 1, title: slide.title })}
                aria-current={index === selected ? "true" : undefined}
                onClick={() => { setRotation(false); embla?.scrollTo(index, reduced); }}>
                <span aria-hidden="true" className={cn("motion-control h-1.5 w-4 rounded-full border border-input", index === selected && "border-primary bg-primary")} />
              </Button>
            ))}
          </div>
        )}
      </div>
      <p className="sr-only" aria-live={rotating ? "off" : "polite"} aria-atomic="true">
        {t("announcement", { index: selected + 1, count: slides.length, title: current.title })}
      </p>
    </section>
  );
}

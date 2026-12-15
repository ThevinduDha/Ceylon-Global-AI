"use client";

import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import Image, { type StaticImageData } from "next/image";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";

import styles from "./cinematic-hero.module.css";
import { LotusBloom } from "./lotus-bloom";

export type HeroStudy = {
  id: string;
  image: StaticImageData;
  position: string;
  mobilePosition: string;
  title: string;
  description: string;
  credit?: string;
};

const reducedQuery = "(prefers-reduced-motion: reduce)";
const interval = 3000;

type CinematicHeroProps = {
  id: string;
  headingId: string;
  slides: readonly HeroStudy[];
  eyebrow: string;
  headline: readonly [string, string];
  description: string;
  studyLabel: string;
  credit: string;
  header?: ReactNode;
  editorial?: ReactNode;
  children: ReactNode;
};

function subscribeMotion(change: () => void) {
  const media = window.matchMedia(reducedQuery);
  media.addEventListener("change", change);
  return () => media.removeEventListener("change", change);
}

function subscribeVisibility(change: () => void) {
  document.addEventListener("visibilitychange", change);
  return () => document.removeEventListener("visibilitychange", change);
}

export function CinematicHero({ id, headingId, slides, eyebrow, headline, description, studyLabel, credit, header, editorial, children }: CinematicHeroProps) {
  const slideshow = useTranslations("Slideshow");
  const viewportId = useId();
  const reduced = useSyncExternalStore(subscribeMotion, () => matchMedia(reducedQuery).matches, () => true);
  const hidden = useSyncExternalStore(subscribeVisibility, () => document.hidden, () => true);
  const [selected, setSelected] = useState(0);
  const [displayed, setDisplayed] = useState(0);
  const [requested, setRequested] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [hovered, setHovered] = useState(false);
  const [ready, setReady] = useState<ReadonlySet<number>>(() => new Set());
  const [failed, setFailed] = useState<ReadonlySet<number>>(() => new Set());
  const pending = useRef({ index: 0, automatic: false });
  const loadResults = useRef(new Map<number, boolean>());
  const touchOrigin = useRef<{ x: number; y: number } | null>(null);
  const current = slides[selected];
  const next = (selected + 1) % slides.length;
  const rotating = playing && !reduced && !hovered && !hidden;
  const currentReady = ready.has(selected);
  const prepared = rotating && currentReady ? next : -1;

  const select = useCallback((index: number) => {
    setSelected(index);
    if (loadResults.current.get(index)) setDisplayed(index);
  }, []);

  useEffect(() => {
    if (!rotating || requested !== selected || !currentReady) return;
    const timer = window.setTimeout(() => {
      pending.current = { index: next, automatic: true };
      setRequested(next);
      if (loadResults.current.has(next)) select(next);
    }, interval);
    return () => window.clearTimeout(timer);
  }, [selected, next, rotating, requested, currentReady, select]);

  function show(index: number) {
    const target = (index + slides.length) % slides.length;
    setPlaying(false);
    pending.current = { index: target, automatic: false };
    setRequested(target);
    if (loadResults.current.has(target)) select(target);
  }

  function finish(index: number, didFail = false) {
    loadResults.current.set(index, !didFail);
    if (didFail) setFailed((previous) => new Set([...previous, index]));
    setReady((previous) => previous.has(index) ? previous : new Set([...previous, index]));
    if (pending.current.index !== index) return;
    if (pending.current.automatic && !rotating) {
      pending.current = { index: selected, automatic: false };
      setRequested(selected);
      return;
    }
    select(index);
  }

  return (
    <section id={id} aria-labelledby={headingId} tabIndex={-1}
      data-presentation={header ? "preview" : "landing"}
      className={header ? styles.hero : `landing-first-paint ${styles.hero}`}
      onPointerDown={(event) => {
        if (header || event.pointerType !== "touch" || (event.target as HTMLElement).closest("a, button")) return;
        touchOrigin.current = { x: event.clientX, y: event.clientY };
      }}
      onPointerCancel={() => { touchOrigin.current = null; }}
      onPointerUp={(event) => {
        const start = touchOrigin.current;
        touchOrigin.current = null;
        if (!start) return;
        const dx = event.clientX - start.x;
        const dy = event.clientY - start.y;
        if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy)) show(requested + (dx < 0 ? 1 : -1));
      }}
      onFocusCapture={(event) => { if (event.target.matches(":focus-visible")) setPlaying(false); }}>
      <div id={viewportId} className={styles.heroMedia} aria-hidden="true">
        {slides.map((slide, index) => (index === selected || index === requested || index === prepared || ready.has(index)) && !failed.has(index) && (
          <Image key={slide.id} src={slide.image} alt="" fill sizes="(max-width: 767px) min(150svh, 1672px), min(100vw, 1672px)" loading="eager"
            fetchPriority={index === 0 ? "high" : undefined} draggable={false}
            className={styles.heroPhoto} data-current={index === displayed} data-study={slide.id}
            style={{ "--photo-position": slide.position, "--photo-mobile-position": slide.mobilePosition } as CSSProperties}
            onLoad={() => finish(index)} onError={() => finish(index, true)} />
        ))}
      </div>
      {header}
      {editorial && <LotusBloom size={112} className={styles.cornerLotus} />}
      <div className={`${styles.frame} ${styles.heroContent}`}>
        <p className={styles.heroEyebrow}>{eyebrow}</p>
        <h1 id={headingId} className="type-display wrap-anywhere">
          <span className="block">{headline[0]}</span>
          <span className="block">{headline[1]}</span>
        </h1>
        <p className={styles.heroIntro}>{description}</p>
        <div className="flex flex-wrap gap-3">{children}</div>
      </div>
      {editorial && <div className={styles.campaign}>{editorial}</div>}
      <div role="group" aria-label={studyLabel} aria-roledescription={slideshow("carousel")}
        className={`${styles.frame} ${styles.filmstrip}`}
        onPointerEnter={(event) => { if (event.pointerType === "mouse") setHovered(true); }}
        onPointerLeave={(event) => { if (event.pointerType === "mouse") setHovered(false); }}
        onKeyDown={(event) => {
          if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
          event.preventDefault();
          show(requested + (event.key === "ArrowLeft" ? -1 : 1));
        }}>
        <div className={styles.filmCaption} aria-live={rotating ? "off" : "polite"} aria-atomic="true">
          <div>
            <span aria-hidden="true" className={styles.filmIndex}>{String(selected + 1).padStart(2, "0")} / {String(slides.length).padStart(2, "0")}</span>
            <span className={styles.filmTitles}>
              {slides.map((slide, index) => (
                <span key={slide.id} aria-hidden={index !== selected} className={index === selected ? undefined : "invisible"}>
                  {slide.title}
                </span>
              ))}
            </span>
          </div>
          <p>{current.credit ?? credit}{failed.has(selected) && <> · {slideshow("unavailable")}</>}</p>
          <span className="sr-only">{slideshow("position", { index: selected + 1, count: slides.length })}. {current.description}</span>
        </div>
        <div className={styles.filmControls}>
          <button type="button" className={styles.filmButton} aria-controls={viewportId} aria-label={slideshow("previous")} onClick={() => show(requested - 1)}>
            <ChevronLeft size={18} aria-hidden="true" />
          </button>
          <div className="flex" role="group" aria-label={slideshow("indicators")}>
            {slides.map((slide, index) => (
              <button key={slide.id} type="button" className={styles.filmIndicator}
                aria-label={slideshow("show", { index: index + 1, title: slide.title })}
                aria-controls={viewportId} aria-current={index === selected ? "true" : undefined} onClick={() => show(index)}>
                <span aria-hidden="true" />
              </button>
            ))}
          </div>
          <button type="button" className={styles.filmButton} aria-controls={viewportId} aria-label={slideshow("next")} onClick={() => show(requested + 1)}>
            <ChevronRight size={18} aria-hidden="true" />
          </button>
          <button type="button" className={styles.filmButton} aria-controls={viewportId} disabled={reduced}
            aria-label={slideshow(reduced ? "reduced" : playing ? "pause" : "play")}
            onClick={() => setPlaying((value) => !value)}>
            {playing && !reduced ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
          </button>
        </div>
      </div>
    </section>
  );
}

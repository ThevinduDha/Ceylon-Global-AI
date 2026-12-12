"use client";

import { ArrowDownRight, ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import Image, { type StaticImageData } from "next/image";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";

import styles from "./brand-foundation.module.css";

export type HeroStudy = {
  id: string;
  image: StaticImageData;
  position: string;
  mobilePosition: string;
  title: string;
  description: string;
};

const reducedQuery = "(prefers-reduced-motion: reduce)";
const interval = 3000;

function subscribeMotion(change: () => void) {
  const media = window.matchMedia(reducedQuery);
  media.addEventListener("change", change);
  return () => media.removeEventListener("change", change);
}

function subscribeVisibility(change: () => void) {
  document.addEventListener("visibilitychange", change);
  return () => document.removeEventListener("visibilitychange", change);
}

export function CinematicHero({ slides, children }: { slides: readonly HeroStudy[]; children: ReactNode }) {
  const t = useTranslations("BrandFoundation");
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
    if (ready.has(target)) select(target);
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
    <section id="identity" aria-labelledby="brand-title" className={styles.hero}
      onFocusCapture={(event) => { if (event.target.matches(":focus-visible")) setPlaying(false); }}>
      <div id={viewportId} className={styles.heroMedia} aria-hidden="true">
        {slides.map((slide, index) => (index === selected || index === requested || index === prepared || ready.has(index)) && !failed.has(index) && (
          <Image key={slide.id} src={slide.image} alt="" fill sizes="(max-width: 767px) 150svh, 100vw" loading="eager"
            fetchPriority={index === 0 ? "high" : undefined} draggable={false}
            className={styles.heroPhoto} data-current={index === displayed} data-study={slide.id}
            style={{ "--photo-position": slide.position, "--photo-mobile-position": slide.mobilePosition } as CSSProperties}
            onLoad={() => finish(index)} onError={() => finish(index, true)} />
        ))}
      </div>
      {children}
      <div className={`${styles.frame} ${styles.heroContent}`}>
        <p className={styles.heroEyebrow}>{t("eyebrow")}</p>
        <h1 id="brand-title" className="type-display wrap-anywhere">
          <span className="block">{t("headlineStart")}</span>
          <span className="block">{t("headlineEnd")}</span>
        </h1>
        <p className={styles.heroIntro}>{t("introduction")}</p>
        <div className="flex flex-wrap gap-3">
          <a href="#platform" className={`${styles.heroAction} ${styles.heroPrimary}`}>
            {t("explorePlatform")}<ArrowDownRight aria-hidden="true" size={18} />
          </a>
          <a href="#workspace" className={styles.heroAction}>{t("seeWorkspace")}</a>
        </div>
      </div>
      <div role="group" aria-label={t("studies")} aria-roledescription={slideshow("carousel")}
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
          <p>{t("studyCredit")}{failed.has(selected) && <> · {slideshow("unavailable")}</>}</p>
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

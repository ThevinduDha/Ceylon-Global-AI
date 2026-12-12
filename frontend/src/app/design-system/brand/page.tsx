import { ChartNoAxesCombined, ClipboardCheck, Compass, ScanLine } from "lucide-react";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages, getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";

import { LanguageSwitcher } from "@/components/theme/language-switcher";
import { ThemeSwitcher } from "@/components/theme/theme-switcher";
import styles from "./brand-foundation.module.css";
import { BrandControls } from "./brand-controls";
import { CinematicHero } from "./cinematic-hero";
import { HeritageMark, marks } from "./heritage-marks";
import { PricingSpecimen } from "./pricing-specimen";
import ancient from "./studies/ancient-royal-ceylon.webp";
import trade from "./studies/historic-global-trade.webp";
import ocean from "./studies/pearl-indian-ocean.webp";
import gallery from "./studies/royal-craft-gallery.webp";
import traditions from "./studies/timeless-traditions.webp";

export const dynamic = "force-dynamic";

const palette = [
  { token: "navy", swatch: "--palette-navy", value: "#10243B" },
  { token: "sapphire", swatch: "--palette-sapphire", value: "#234E78" },
  { token: "gold", swatch: "--palette-gold", value: "#B49A64" },
  { token: "ivory", swatch: "--palette-ivory", value: "#F6F1E7" },
  { token: "midnight", swatch: "--palette-midnight", value: "#101820" },
  { token: "green", swatch: "--palette-green", value: "#24483C" },
  { token: "softBlue", swatch: "--palette-soft-blue", value: "#E8EFF5" },
] as const;

const scenes = [
  { id: "ancient", image: ancient, position: "62% 45%", mobilePosition: "74% 42%" },
  { id: "ocean", image: ocean, position: "67% 48%", mobilePosition: "78% 41%" },
  { id: "gallery", image: gallery, position: "70% 48%", mobilePosition: "73% 39%" },
  { id: "trade", image: trade, position: "65% 48%", mobilePosition: "69% 43%" },
  { id: "traditions", image: traditions, position: "68% 46%", mobilePosition: "74% 44%" },
] as const;

const modules = [
  { id: "studio", tone: "navy", Icon: ScanLine },
  { id: "markets", tone: "sapphire", Icon: ChartNoAxesCombined },
  { id: "consultant", tone: "soft", Icon: Compass },
  { id: "readiness", tone: "soft", Icon: ClipboardCheck },
] as const;

export async function generateMetadata() {
  const t = await getTranslations("BrandFoundation");
  return { title: t("title"), robots: { index: false, follow: false } };
}

export default async function BrandFoundationPage() {
  if (process.env.NODE_ENV !== "development") notFound();

  const [t, a11y, locale, { Accessibility, Appearance, BrandFoundation, Navigation, Slideshow }] = await Promise.all([
    getTranslations("BrandFoundation"), getTranslations("Accessibility"), getLocale(), getMessages(),
  ]);
  const slides = scenes.map((scene) => ({ ...scene, title: t(`scenes.${scene.id}.title`), description: t(`scenes.${scene.id}.description`) }));

  return <>
    <a href="#brand-content" className="sr-only focus:not-sr-only focus:absolute focus:start-4 focus:top-4 focus:z-50 focus:bg-card focus:px-4 focus:py-3">{a11y("skip")}</a>
    <main id="brand-content" tabIndex={-1} className={styles.preview}>
      <NextIntlClientProvider messages={{ Appearance, BrandFoundation, Navigation, Slideshow }}>
        <CinematicHero slides={slides}>
          <header className={styles.heroHeader} data-testid="brand-header">
            <div className={`${styles.frame} ${styles.headerGrid}`}>
              <Link href="/design-system" prefetch={false} aria-label={t("backToSystem")} className="flex min-h-11 w-fit flex-col justify-center py-1" lang="en">
                <span className="text-2xl/[0.95] [font-family:Georgia,serif] tracking-[-0.035em]">Ceylon</span>
                <span className="mt-1 text-[0.625rem] leading-tight font-semibold tracking-[0.17em] uppercase">Global AI</span>
              </Link>
              <nav className={styles.heroNav} aria-label={t("navigation")}>
                <a href="#platform">{t("platform")}</a>
                <a href="#palette">{t("paletteTitle")}</a>
                <a href="#marks">{t("identity")}</a>
              </nav>
              <div className={styles.heroPreferences}><LanguageSwitcher /><ThemeSwitcher compact /></div>
            </div>
          </header>
        </CinematicHero>
      </NextIntlClientProvider>

      <section id="platform" className={`${styles.frame} space-y-7 py-12 sm:py-16`} aria-labelledby="platform-title">
        <div className="max-w-2xl space-y-3">
          <h2 id="platform-title" className="type-page">{t("platformTitle")}</h2>
          <p className="max-w-prose text-sm/relaxed text-muted-foreground sm:text-base/relaxed">{t("platformDescription")}</p>
        </div>
        <ul className={styles.featureGrid}>
          {modules.map(({ id, tone, Icon }) => <li key={id} className={styles.featureCard} data-tone={tone}>
            <Icon aria-hidden="true" className={styles.featureIcon} strokeWidth={1.5} />
            <div className="space-y-2">
              <h3 className="text-xl font-semibold sm:text-2xl">{t(`modules.${id}.title`)}</h3>
              <p>{t(`modules.${id}.description`)}</p>
            </div>
          </li>)}
        </ul>
      </section>

      <section id="palette" aria-labelledby="palette-title" className="border-y bg-card">
        <div className={`${styles.frame} space-y-8 py-10 sm:py-14`}>
          <div className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-3">
            <h2 id="palette-title" className="type-page">{t("paletteTitle")}</h2>
            <p className="max-w-lg text-sm/relaxed text-muted-foreground">{t("paletteDescription")}</p>
          </div>
          <ul className="grid grid-cols-2 gap-x-3 gap-y-5 border-b pb-7 sm:grid-cols-4 lg:grid-cols-7">
            {palette.map(({ token, swatch, value }) => <li key={token} className="min-w-0 space-y-2">
              <span aria-hidden="true" className="block h-14 border border-foreground/15 lg:h-24" style={{ background: `var(${swatch})` }} />
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <span className="text-sm font-semibold">{t(`palette.${token}`)}</span>
                <code className="text-xs tabular-nums text-muted-foreground" lang="en">{value}</code>
              </div>
            </li>)}
          </ul>
          <div className="grid gap-7 md:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] md:gap-10">
            <div className="space-y-3">
              <h3 className="type-section">{t("typeTitle")}</h3>
              <p className="max-w-prose text-sm/relaxed text-muted-foreground">{t("typeDescription")}</p>
            </div>
            <div className="grid gap-4 border-s-2 border-accent ps-5 text-lg sm:ps-7">
              <p lang="en" className="text-2xl [font-family:var(--type-display)]">From Ceylon to the world.</p>
              <p lang="si" className="font-semibold">අතින් නිම කළ රෙදිපිළි</p>
              <p lang="ta" className="font-semibold">கையால் நெய்த துணிகள்</p>
            </div>
          </div>
        </div>
      </section>

      <section id="marks" className={`${styles.frame} space-y-7 py-12 sm:py-16`} aria-labelledby="marks-title">
        <div className="space-y-3">
          <h2 id="marks-title" className="type-page">{t("marksTitle")}</h2>
          <p className="max-w-prose text-sm/relaxed text-muted-foreground sm:text-base/relaxed">{t("marksDescription")}</p>
        </div>
        <ul className="grid gap-4 md:grid-cols-3">
          {marks.map((mark) => <li key={mark} data-mark={mark} className="min-w-0 border bg-card">
            <div className="grid grid-cols-2" aria-label={t("markApplications")} role="group">
              <div className="grid min-h-32 min-w-0 place-items-center gap-3 bg-[var(--palette-ivory)] p-3 text-[var(--palette-navy)]">
                <HeritageMark mark={mark} className="size-12 sm:size-16" />
                <div className={styles.markLockup} lang="en"><HeritageMark mark={mark} className="size-6 shrink-0" /><span>Ceylon Global AI</span></div>
              </div>
              <div className="grid min-h-32 min-w-0 place-items-center gap-3 bg-[var(--palette-navy)] p-3 text-[var(--palette-ivory)]">
                <HeritageMark mark={mark} className="size-12 text-[var(--palette-gold)] sm:size-16" />
                <div className="flex items-center gap-4" aria-hidden="true">
                  <HeritageMark mark={mark} className="size-4 text-[var(--palette-gold)]" />
                  <HeritageMark mark={mark} className="size-8 text-[var(--palette-gold)]" />
                </div>
              </div>
            </div>
            <div className="space-y-2 border-t p-5">
              <h3 className="text-lg font-semibold">{t(`marks.${mark}.title`)}</h3>
              <p className="text-sm/relaxed text-muted-foreground">{t(`marks.${mark}.description`)}</p>
            </div>
          </li>)}
        </ul>
      </section>

      <section id="workspace" className="border-t bg-secondary py-10 sm:py-14" aria-labelledby="workspace-title">
        <div className={`${styles.frame} space-y-7`}>
          <header className="border-s-2 border-accent ps-4 text-secondary-foreground sm:ps-5">
            <h2 id="workspace-title" className="type-page">{t("workspace")}</h2>
            <p className="mt-2 max-w-prose text-sm/relaxed">{t("fixtureDisclosure")}</p>
          </header>
          <NextIntlClientProvider messages={{ Accessibility, BrandFoundation }}>
            <div className="grid overflow-hidden border bg-card lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
              <BrandControls />
              <PricingSpecimen locale={locale} />
            </div>
          </NextIntlClientProvider>
        </div>
      </section>
    </main>
    <footer className="border-t bg-card">
      <div className={`${styles.frame} flex flex-wrap items-center justify-between gap-3 py-5`}>
        <span lang="en" className="font-medium">Ceylon Global AI</span>
        <Link href="/design-system" prefetch={false} className="inline-flex min-h-11 items-center text-sm font-medium text-secondary-text underline-offset-4 hover:underline">{t("backToSystem")}</Link>
      </div>
    </footer>
  </>;
}

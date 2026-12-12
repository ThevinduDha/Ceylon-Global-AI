import { ArrowDownRight, ChartNoAxesCombined, ClipboardCheck, Compass, ScanLine } from "lucide-react";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages, getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";

import { LanguageSwitcher } from "@/components/theme/language-switcher";
import { ThemeSwitcher } from "@/components/theme/theme-switcher";
import { CinematicHero } from "@/components/shared/cinematic-hero";
import heroStyles from "@/components/shared/cinematic-hero.module.css";
import cardStyles from "@/components/shared/premium-features.module.css";
import { getCinematicStudies } from "@/lib/cinematic-studies";
import styles from "./brand-foundation.module.css";
import { BrandControls } from "./brand-controls";
import { HeritageMark, marks } from "./heritage-marks";
import { PricingSpecimen } from "./pricing-specimen";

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

const modules = [
  { id: "studio", tone: "navy", Icon: ScanLine },
  { id: "markets", tone: "sapphire", Icon: ChartNoAxesCombined },
  { id: "consultant", tone: "soft", Icon: Compass },
  { id: "readiness", tone: "soft", Icon: ClipboardCheck },
] as const;

const markSizes = [
  { label: "16 px", tile: "size-4 rounded-[3px]", mark: "size-3" },
  { label: "24 px", tile: "size-6 rounded-sm", mark: "size-[1.125rem]" },
  { label: "32 px", tile: "size-8 rounded-md", mark: "size-6" },
  { label: "48 px", tile: "size-12 rounded-lg", mark: "size-9" },
] as const;

export async function generateMetadata() {
  const t = await getTranslations("BrandFoundation");
  return { title: t("title"), robots: { index: false, follow: false } };
}

export default async function BrandFoundationPage() {
  if (process.env.NODE_ENV !== "development") notFound();

  const [t, a11y, appearance, locale, { Accessibility, Appearance, BrandFoundation, Navigation, Slideshow }, slides] = await Promise.all([
    getTranslations("BrandFoundation"), getTranslations("Accessibility"), getTranslations("Appearance"), getLocale(), getMessages(), getCinematicStudies(),
  ]);

  return <>
    <a href="#brand-content" className="sr-only focus:not-sr-only focus:absolute focus:start-4 focus:top-4 focus:z-50 focus:bg-card focus:px-4 focus:py-3">{a11y("skip")}</a>
    <main id="brand-content" tabIndex={-1} className={styles.preview}>
      <NextIntlClientProvider messages={{ Appearance, Navigation, Slideshow }}>
        <CinematicHero id="identity" headingId="brand-title" slides={slides}
          eyebrow={t("eyebrow")} headline={[t("headlineStart"), t("headlineEnd")]} description={t("introduction")}
          studyLabel={t("studies")} credit={t("studyCredit")} header={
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
        }>
          <a key="platform" href="#platform" className={`${heroStyles.heroAction} ${heroStyles.heroPrimary}`}>
            {t("explorePlatform")}<ArrowDownRight aria-hidden="true" size={18} />
          </a>
          <a key="workspace" href="#workspace" className={heroStyles.heroAction}>{t("seeWorkspace")}</a>
        </CinematicHero>
      </NextIntlClientProvider>

      <section id="platform" className={`${styles.frame} @container/premium-features space-y-7 py-12 sm:py-16`} aria-labelledby="platform-title">
        <div className="max-w-2xl space-y-3">
          <h2 id="platform-title" className="type-page">{t("platformTitle")}</h2>
          <p className="max-w-prose text-sm/relaxed text-muted-foreground sm:text-base/relaxed">{t("platformDescription")}</p>
        </div>
        <ul className={cardStyles.featureGrid}>
          {modules.map(({ id, tone, Icon }) => <li key={id} className={cardStyles.featureCard} data-tone={tone}>
            <Icon aria-hidden="true" className={cardStyles.featureIcon} strokeWidth={1.5} />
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
        <ul className="grid gap-4 lg:grid-cols-3">
          {marks.map((mark) => <li key={mark} data-mark={mark} className="grid min-w-0 grid-rows-[1fr_auto] overflow-hidden rounded-lg border bg-card">
            <div className="space-y-2 p-5">
              <h3 className="text-lg font-semibold">{t(`marks.${mark}.title`)}</h3>
              <p className="text-sm/relaxed text-muted-foreground">{t(`marks.${mark}.description`)}</p>
            </div>
            <div aria-label={t("markApplications")} role="group" className="grid sm:grid-cols-2 lg:grid-cols-1">
              {(["light", "dark"] as const).map((tone) => <div key={tone} data-mark-tone={tone} className={styles.markSurface}>
                <p className="text-xs font-medium">{appearance(tone)}</p>
                <div className={styles.markLockup} lang="en">
                  <HeritageMark mark={mark} className={`size-12 shrink-0 ${styles.lockupEmblem}`} />
                  <span className="min-w-0">
                    <span className={styles.lockupName}>Ceylon</span>
                    <span className={styles.lockupDescriptor}>Global AI</span>
                  </span>
                </div>
                <ul className="flex flex-wrap items-end gap-x-4 gap-y-2 border-t border-current/20 pt-3">
                  {markSizes.map(({ label, tile, mark: size }, index) => <li key={label} className="grid justify-items-center gap-1">
                    <span data-icon-size={label} className={`${styles.markTile} ${tile}`}>
                      <HeritageMark mark={mark} compact={index < 3} className={size} />
                    </span>
                    <span className="text-xs tabular-nums">{label}</span>
                  </li>)}
                </ul>
              </div>)}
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

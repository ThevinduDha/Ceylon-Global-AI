import { ArrowDown, ArrowUpRight } from "lucide-react";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import Link from "next/link";

import { CinematicHero } from "@/components/shared/cinematic-hero";
import styles from "@/components/shared/cinematic-hero.module.css";
import { getCinematicStudies } from "@/lib/cinematic-studies";

export async function HeroSection() {
  const [t, brand, { Slideshow }, slides] = await Promise.all([
    getTranslations("Landing.hero"),
    getTranslations("BrandFoundation"),
    getMessages(),
    getCinematicStudies(),
  ]);

  return (
    <NextIntlClientProvider messages={{ Slideshow }}>
      <CinematicHero id="home" headingId="hero-heading" slides={slides}
        eyebrow={t("eyebrow")} headline={[brand("headlineStart"), brand("headlineEnd")]}
        description={t("description")} studyLabel={brand("studies")} credit={brand("studyCredit")}>
        <Link key="register" href="/register" className={`${styles.heroAction} ${styles.heroPrimary}`}>
          {t("explore")} <ArrowUpRight aria-hidden="true" size={18} />
        </Link>
        <a key="features" href="#features" className={styles.heroAction}>
          {t("learn")} <ArrowDown aria-hidden="true" size={18} />
        </a>
      </CinematicHero>
    </NextIntlClientProvider>
  );
}

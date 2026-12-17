import { ArrowRight } from "lucide-react";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import Link from "next/link";

import { CinematicHero } from "@/components/shared/cinematic-hero";
import styles from "@/components/shared/cinematic-hero.module.css";
import { LotusBloom } from "@/components/shared/lotus-bloom";
import { getCinematicStudies } from "@/lib/cinematic-studies";
import heritage from "@/assets/cinematic/heritage-hero-01.webp";

export async function HeroSection() {
  const [t, brand, { Slideshow }, slides] = await Promise.all([
    getTranslations("Landing.hero"),
    getTranslations("BrandFoundation"),
    getMessages(),
    getCinematicStudies(),
  ]);

  return (
    <NextIntlClientProvider messages={{ Slideshow }}>
      <CinematicHero id="home" headingId="hero-heading"
        slides={[{ id: "heritage", image: heritage, position: "50% 35%", mobilePosition: "27% 32%",
          title: t("studyTitle"), description: t("studyDescription"), credit: t("studyCredit") }, ...slides]}
        eyebrow={t("eyebrow")} headline={[t("headlineStart"), t("headlineEnd")]}
        description={t("description")} studyLabel={brand("studies")} credit={t("studyDisclosure")}
        editorial={<>
          <p>{t("campaignEyebrow")}</p>
          <h2><span>{t("campaignStart")}</span> <em>{t("campaignEnd")}</em></h2>
          <p>{t("campaignLine")}</p>
          <LotusBloom size={42} />
        </>}>
        <Link key="register" href="/register" className={`${styles.heroAction} ${styles.heroPrimary}`}>
          {t("explore")} <ArrowRight aria-hidden="true" size={18} />
        </Link>
        <Link key="artisans" href="/artisans" className={styles.heroAction}>{t("learn")}</Link>
      </CinematicHero>
    </NextIntlClientProvider>
  );
}

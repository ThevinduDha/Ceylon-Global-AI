import "@/features/landing/heritage.css";
import { getTranslations } from "next-intl/server";
import { localizedMetadata } from "@/i18n/metadata";

import { CallToActionSection } from "@/features/landing/components/call-to-action-section";
import { CraftsmanshipSection } from "@/features/landing/components/craftsmanship-section";
import { FeaturesSection } from "@/features/landing/components/features-section";
import { HeroSection } from "@/features/landing/components/hero-section";
import { HowItWorksSection } from "@/features/landing/components/how-it-works-section";
import { LandingFooter } from "@/features/landing/components/landing-footer";
import { LandingHeader } from "@/features/landing/components/landing-header";
import { LandingMotion } from "@/features/landing/components/landing-motion";
import { ActorPortals } from "@/features/landing/components/actor-portals";
import { MarketReadinessSection } from "@/features/landing/components/market-readiness-section";
import { ProblemSection } from "@/features/landing/components/problem-section";

export const generateMetadata = () => localizedMetadata("home");

export default async function Home() {
  const t = await getTranslations("Accessibility");
  return (
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-card focus:px-4 focus:py-2 focus:shadow-panel"
      >
        {t("skip")}
      </a>
      <LandingHeader />
      <main id="main-content" tabIndex={-1} className="heritage-landing">
        <HeroSection />
        <div className="heritage-below-hero landing-palette">
          <ActorPortals />
          <ProblemSection />
          <FeaturesSection />
          <HowItWorksSection />
          <CraftsmanshipSection />
          <MarketReadinessSection />
          <CallToActionSection />
        </div>
      </main>
      <LandingMotion />
      <LandingFooter />
    </>
  );
}

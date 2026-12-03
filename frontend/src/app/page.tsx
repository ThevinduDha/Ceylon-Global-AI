import type { Metadata } from "next";

import { CallToActionSection } from "@/features/landing/components/call-to-action-section";
import { FeaturesSection } from "@/features/landing/components/features-section";
import { HeroSection } from "@/features/landing/components/hero-section";
import { HowItWorksSection } from "@/features/landing/components/how-it-works-section";
import { LandingFooter } from "@/features/landing/components/landing-footer";
import { LandingHeader } from "@/features/landing/components/landing-header";
import { ProblemSection } from "@/features/landing/components/problem-section";
import { SolutionSection } from "@/features/landing/components/solution-section";
import { TargetUsersSection } from "@/features/landing/components/target-users-section";

export const metadata: Metadata = {
  title: "Ceylon Global AI | Local Craft, Global Opportunity",
  description:
    "A decision-support platform designed to help Sri Lankan artisans explore global markets, present their products, and prepare for export opportunities.",
};

export default function Home() {
  return (
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-card focus:px-4 focus:py-2 focus:shadow-panel"
      >
        Skip to content
      </a>
      <LandingHeader />
      <main id="main-content" tabIndex={-1}>
        <HeroSection />
        <ProblemSection />
        <SolutionSection />
        <FeaturesSection />
        <HowItWorksSection />
        <TargetUsersSection />
        <CallToActionSection />
      </main>
      <LandingFooter />
    </>
  );
}

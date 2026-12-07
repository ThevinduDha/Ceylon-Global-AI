import { getTranslations } from "next-intl/server";
import { Container } from "@/components/layout/container";
import { EditorialSplit } from "@/components/layout/editorial-section";
import { EditorialPhoto } from "@/components/shared/visual-presentation";
import batik from "../../../../public/images/brand/luxury-batik.webp";

export async function ProblemSection() {
  const t = await getTranslations("Landing");

  return (
    <section id="about" aria-labelledby="about-heading" tabIndex={-1} className="scroll-mt-4 bg-card py-12 sm:py-16 lg:py-24">
      <Container className="max-w-[90rem]">
        <EditorialSplit mediaSide="start" media={
          <EditorialPhoto image={batik} alt={t("problem.alt")} position="76% 50%"
            sizes="(min-width: 1440px) 800px, (min-width: 768px) 59vw, (min-width: 640px) calc(100vw - 48px), calc(100vw - 32px)"
            caption={t("illustration")} />
        }>
          <p className="text-sm font-semibold text-primary">{t("problem.eyebrow")}</p>
          <h2 id="about-heading" className="text-3xl/tight font-semibold tracking-tight sm:text-4xl/tight">{t("problem.title")}</h2>
          <p className="text-base/relaxed text-muted-foreground">{t("problem.description")}</p>
          <p className="border-s-2 border-accent ps-4 text-base/relaxed">{t("problem.approach")}</p>
        </EditorialSplit>
      </Container>
    </section>
  );
}
